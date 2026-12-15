import { Test, type TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import {
  createTestDataSource,
  cleanAllTables,
} from '../test/create-test-data-source';
import { seedVideo, seedSession } from '../test/video-persistence';
import { UploadCompletionStoreService } from './upload-completion-store.service';
import { UploadControlStoreService } from './upload-control-store.service';
import type { UploadSnapshot } from './videos.types';
import { UploadCompletionReconcilerService } from './upload-completion-reconciler.service';
import {
  StorageService,
  StorageObjectNotFoundException,
} from '../storage/storage.service';

// Authored first, NOT executed. Requires migrated, guarded disposable DB.
describe('UploadCompletionStoreService (real PostgreSQL)', () => {
  let db: DataSource;
  let module: TestingModule;
  let store: UploadCompletionStoreService;
  let control: UploadControlStoreService;
  let snapshot: UploadSnapshot;
  let reconciler: UploadCompletionReconcilerService;
  const storage = {
    headObject: jest.fn(),
    completeMultipart: jest.fn(),
    abortMultipart: jest.fn(),
    deleteObject: jest.fn(),
  };
  const parts = [{ partNumber: 1, etag: '"part"' }];
  beforeAll(async () => {
    db = await createTestDataSource([], { synchronize: false }).initialize();
    module = await Test.createTestingModule({
      providers: [
        UploadCompletionStoreService,
        UploadControlStoreService,
        UploadCompletionReconcilerService,
        { provide: StorageService, useValue: storage },
        { provide: DataSource, useValue: db },
      ],
    }).compile();
    store = module.get(UploadCompletionStoreService);
    control = module.get(UploadControlStoreService);
    reconciler = module.get(UploadCompletionReconcilerService);
  });
  beforeEach(async () => {
    jest.resetAllMocks();
    await cleanAllTables(db);
    const video = await seedVideo(db, '3');
    const sessionId = await seedSession(db, video.videoId, '3');
    await db.query(
      "UPDATE video_upload_sessions SET status='uploading',upload_id='remote' WHERE id=$1",
      [sessionId],
    );
    snapshot = {
      videoId: video.videoId,
      sessionId,
      generation: 1,
      originalKey: `original/${video.videoId}`,
      expectedSize: '3',
      partSize: 67108864,
      partCount: 1,
      expiresAt: new Date(Date.now() + 86400000),
      status: 'uploading',
      videoStatus: 'draft',
    };
  });
  afterEach(async () => {
    await cleanAllTables(db);
  });
  afterAll(async () => {
    await module?.close();
    if (db?.isInitialized) await db.destroy();
  });
  async function frozen() {
    const claim = await store.claim(snapshot, parts);
    if (!claim.token) throw new Error('Expected exclusive claim');
    await store.freeze(snapshot, claim.token, parts);
    return claim.token;
  }
  it('should commit completed + processing + exactly one payloadv1 outbox with no Redis dependency', async () => {
    const token = await frozen();
    await store.finish(snapshot, token);
    expect(await store.claim(snapshot, parts)).toMatchObject({
      token: null,
      status: 'completed',
      videoStatus: 'processing',
    });
    const rows = await db.query<
      { payload: unknown; execution_attempts: number }[]
    >('SELECT payload,execution_attempts FROM video_processing_outbox');
    expect(rows).toHaveLength(1);
    expect(rows[0].execution_attempts).toBe(0);
    expect(rows[0].payload).toMatchObject({
      version: 1,
      videoId: snapshot.videoId,
      generation: 1,
      originalKey: snapshot.originalKey,
    });
    const [session] = await db.query<{ status: string }[]>(
      'SELECT status FROM video_upload_sessions WHERE id=$1',
      [snapshot.sessionId],
    );
    expect(session.status).toBe('completed');
  });
  it('should roll back all final transitions if outbox insertion violates its contract', async () => {
    const token = await frozen();
    await db.query(
      "INSERT INTO video_processing_outbox(video_id,generation,payload) VALUES($1,1,'{}')",
      [snapshot.videoId],
    );
    await expect(store.finish(snapshot, token)).rejects.toThrow();
    const [state] = await db.query<{ status: string; video_status: string }[]>(
      'SELECT s.status,v.status AS video_status FROM video_upload_sessions s JOIN videos v ON v.id=s.video_id WHERE s.id=$1',
      [snapshot.sessionId],
    );
    expect(state).toEqual({ status: 'completing', video_status: 'draft' });
  });
  it('should conflict with abort/sign while completion owns the lease and permanently after freeze', async () => {
    const token = await frozen();
    await expect(control.claim(snapshot, true)).rejects.toThrow();
    await store.defer(snapshot, token);
    await expect(control.claim(snapshot, true)).rejects.toThrow();
    await expect(control.claim(snapshot)).rejects.toThrow();
  });
  it('should unfreeze a proven not-sent attempt only with its live token and identical manifest', async () => {
    const token = await frozen();
    await expect(
      store.unfreezeNotSent(snapshot, randomUUID(), parts),
    ).rejects.toThrow();
    await expect(
      store.unfreezeNotSent(snapshot, token, [
        { partNumber: 1, etag: 'foreign' },
      ]),
    ).rejects.toThrow();
    await store.heartbeat(snapshot, token);
    await store.unfreezeNotSent(snapshot, token, parts);
    const [row] = await db.query<
      { status: string; manifest: unknown; lease_token: string | null }[]
    >(
      'SELECT status,manifest,lease_token FROM video_upload_sessions WHERE id=$1',
      [snapshot.sessionId],
    );
    expect(row).toEqual({
      status: 'uploading',
      manifest: null,
      lease_token: token,
    });
    await store.defer(snapshot, token);
    expect((await store.claim(snapshot, parts)).recovering).toBe(false);
    expect(await db.query('SELECT id FROM video_processing_outbox')).toEqual(
      [],
    );
  });
  it('should never unfreeze or renew an expired token even before a replacement claim', async () => {
    const token = await frozen();
    await db.query(
      "UPDATE video_upload_sessions SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",
      [snapshot.sessionId],
    );
    await expect(
      store.unfreezeNotSent(snapshot, token, parts),
    ).rejects.toThrow();
    await expect(store.heartbeat(snapshot, token)).rejects.toThrow();
    expect((await store.claim(snapshot, parts)).recovering).toBe(true);
  });
  it('should bound renewal waiting behind a locked session without stealing or unfreezing it', async () => {
    const token = await frozen();
    const runner = db.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      await runner.query(
        'SELECT id FROM video_upload_sessions WHERE id=$1 FOR UPDATE',
        [snapshot.sessionId],
      );
      await expect(store.heartbeat(snapshot, token)).rejects.toMatchObject({
        driverError: { code: '55P03' },
      });
    } finally {
      await runner.rollbackTransaction();
      await runner.release();
    }
    expect(await store.claim(snapshot, parts)).toMatchObject({
      token: null,
      status: 'completing',
    });
  });
  it('should reject another manifest even during a live completion and preserve the original', async () => {
    await frozen();
    await expect(
      store.claim(snapshot, [{ partNumber: 1, etag: '"changed"' }]),
    ).rejects.toMatchObject({ errorCode: 'UPLOAD_MANIFEST_CONFLICT' });
    expect(await store.claim(snapshot, parts)).toMatchObject({
      token: null,
      status: 'completing',
    });
  });
  it('should compare JSONB manifest values rather than object property order', async () => {
    await frozen();
    await db.query(
      'UPDATE video_upload_sessions SET manifest=$2::jsonb WHERE id=$1',
      [snapshot.sessionId, JSON.stringify([{ etag: '"part"', partNumber: 1 }])],
    );
    expect(await store.claim(snapshot, parts)).toMatchObject({
      token: null,
      status: 'completing',
    });
  });
  it('should reject new completion after expiry but recover an already frozen manifest after expiry', async () => {
    const token = await frozen();
    await store.defer(snapshot, token);
    await db.query(
      "UPDATE video_upload_sessions SET created_at=created_at-interval '25 hours',expires_at=expires_at-interval '25 hours' WHERE id=$1",
      [snapshot.sessionId],
    );
    const retry = await store.claim(snapshot, parts);
    expect(retry.recovering).toBe(true);
    await store.finish(snapshot, retry.token!);
  });
  it('should reject expired uploading without freezing or enqueuing', async () => {
    await db.query(
      "UPDATE video_upload_sessions SET created_at=created_at-interval '25 hours',expires_at=expires_at-interval '25 hours' WHERE id=$1",
      [snapshot.sessionId],
    );
    await expect(store.claim(snapshot, parts)).rejects.toMatchObject({
      errorCode: 'UPLOAD_STATE_CONFLICT',
    });
    expect(await db.query('SELECT id FROM video_processing_outbox')).toEqual(
      [],
    );
  });
  it('should reject a stale token after a replacement claim without changing the new owner', async () => {
    const token = await frozen();
    await store.defer(snapshot, token);
    const replacement = await store.claim(snapshot, parts);
    await expect(store.finish(snapshot, token)).rejects.toMatchObject({
      errorCode: 'UPLOAD_STATE_CONFLICT',
    });
    await store.defer(snapshot, token);
    await store.finish(snapshot, replacement.token!);
    expect(
      await db.query('SELECT id FROM video_processing_outbox'),
    ).toHaveLength(1);
  });
  it('should reject mismatched durable key, generation and declared size', async () => {
    for (const changed of [
      { originalKey: 'other' },
      { generation: 2 },
      { expectedSize: '4' },
      { sessionId: randomUUID() },
    ])
      await expect(
        store.claim({ ...snapshot, ...changed }, parts),
      ).rejects.toMatchObject({ errorCode: 'UPLOAD_STATE_CONFLICT' });
  });
  it('should not touch reservation fences or reclaim uncertain writers on completion', async () => {
    await db.query(
      `INSERT INTO video_resource_reservations
      (video_id,upload_session_id,generation,device_group,writer_state,fence,projected_bytes,last_signed_put_expires_at)
      VALUES($1,$2,1,'test-device','unresolved',7,2097158,clock_timestamp()+interval '15 minutes')`,
      [snapshot.videoId, snapshot.sessionId],
    );
    const token = await frozen();
    const before = await db.query<unknown>(
      'SELECT * FROM video_resource_reservations',
    );
    expect(before).toHaveLength(1);
    await store.finish(snapshot, token);
    expect(await db.query('SELECT * FROM video_resource_reservations')).toEqual(
      before,
    );
  });

  // Reconciliation regressions authored before the new store query; NOT RUN.
  it('should claim only expired completing intents, even after the absolute upload deadline', async () => {
    expect(await store.claimNextReconciliation([])).toBeNull();
    const old = await frozen();
    expect(await store.claimNextReconciliation([])).toBeNull();
    await db.query(
      "UPDATE video_upload_sessions SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",
      [snapshot.sessionId],
    );
    await db.query(
      "UPDATE video_upload_sessions SET created_at=created_at-interval '25 hours',expires_at=expires_at-interval '25 hours' WHERE id=$1",
      [snapshot.sessionId],
    );
    const claim = await store.claimNextReconciliation([]);
    const expiresAt: unknown = expect.any(Date);
    expect(claim).toMatchObject({
      snapshot: {
        ...snapshot,
        status: 'completing',
        expiresAt,
      },
      parts,
    });
    expect(claim!.token).not.toBe(old);
    await expect(store.finish(snapshot, old)).rejects.toMatchObject({
      errorCode: 'UPLOAD_STATE_CONFLICT',
    });
    await store.finish(claim!.snapshot, claim!.token);
    expect(await store.claimNextReconciliation([])).toBeNull();
    expect(
      await db.query('SELECT id FROM video_processing_outbox'),
    ).toHaveLength(1);
  });
  it('should grant only one concurrent recovery claim and fence the previous heartbeat', async () => {
    const old = await frozen();
    await store.defer(snapshot, old);
    const claims = await Promise.all([
      store.claimNextReconciliation([]),
      store.claimNextReconciliation([]),
    ]);
    expect(claims.filter(Boolean)).toHaveLength(1);
    await expect(store.heartbeat(snapshot, old)).rejects.toMatchObject({
      errorCode: 'UPLOAD_STATE_CONFLICT',
    });
    const winner = claims.find((value) => value !== null)!;
    await store.heartbeat(winner.snapshot, winner.token);
    expect(await store.claimNextReconciliation([])).toBeNull();
  });
  it('should skip a heartbeat-held row and not steal its renewed logical claim', async () => {
    const token = await frozen();
    await db.query(
      "UPDATE video_upload_sessions SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",
      [snapshot.sessionId],
    );
    const runner = db.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      await runner.query(
        "UPDATE video_upload_sessions SET lease_until=clock_timestamp()+interval '60 seconds' WHERE id=$1",
        [snapshot.sessionId],
      );
      expect(await store.claimNextReconciliation([])).toBeNull();
      await runner.commitTransaction();
    } finally {
      if (runner.isTransactionActive) await runner.rollbackTransaction();
      await runner.release();
    }
    await store.heartbeat(snapshot, token);
    expect(await store.claimNextReconciliation([])).toBeNull();
  });
  it('should retain every frozen value and reservation on defer, and exclude visited intents in this cycle', async () => {
    const old = await frozen();
    await store.defer(snapshot, old);
    await db.query(
      `INSERT INTO video_resource_reservations
      (video_id,upload_session_id,generation,device_group,writer_state,fence,projected_bytes)
      VALUES($1,$2,1,'test-device','unresolved',7,2097158)`,
      [snapshot.videoId, snapshot.sessionId],
    );
    const reservations = await db.query<unknown>(
      'SELECT * FROM video_resource_reservations',
    );
    const frozenRows = await db.query<unknown>(
      'SELECT manifest,status,upload_id,expected_size FROM video_upload_sessions',
    );
    const claim = await store.claimNextReconciliation([]);
    await store.defer(claim!.snapshot, claim!.token);
    expect(
      await store.claimNextReconciliation([snapshot.sessionId]),
    ).toBeNull();
    expect(
      await db.query(
        'SELECT manifest,status,upload_id,expected_size FROM video_upload_sessions',
      ),
    ).toEqual(frozenRows);
    expect(await db.query('SELECT * FROM video_resource_reservations')).toEqual(
      reservations,
    );
    expect(await db.query('SELECT id FROM video_processing_outbox')).toEqual(
      [],
    );
  });

  it('should recover lost-ACK SUCCESS automatically and keep duplicate cycles fenced to one outbox', async () => {
    const old = await frozen(); // Remote success/ACK loss is injected at the storage boundary, not real MinIO.
    await store.defer(snapshot, old);
    storage.headObject.mockResolvedValue({
      key: snapshot.originalKey,
      size: 3,
      etag: 'opaque-object',
      metadata: {
        'video-id': snapshot.videoId,
        'session-id': snapshot.sessionId,
        generation: '1',
        'declared-size': '3',
      },
    });
    expect(await reconciler.cycle()).toMatchObject({ completed: 1 });
    expect(await reconciler.cycle()).toMatchObject({ examined: 0 });
    expect(
      await db.query('SELECT id FROM video_processing_outbox'),
    ).toHaveLength(1);
    const [state] = await db.query<{ status: string; video_status: string }[]>(
      'SELECT s.status,v.status AS video_status FROM video_upload_sessions s JOIN videos v ON v.id=s.video_id WHERE s.id=$1',
      [snapshot.sessionId],
    );
    expect(state).toEqual({ status: 'completed', video_status: 'processing' });
    expect(storage.completeMultipart).not.toHaveBeenCalled();
  });
  it('should not commit a HEAD result after another logical claim replaces its fence', async () => {
    const old = await frozen();
    await store.defer(snapshot, old);
    let replacement: Awaited<ReturnType<typeof store.claimNextReconciliation>>;
    storage.headObject.mockImplementation(async () => {
      await db.query(
        "UPDATE video_upload_sessions SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",
        [snapshot.sessionId],
      );
      replacement = await store.claimNextReconciliation([]);
      return {
        key: snapshot.originalKey,
        size: 3,
        etag: 'opaque-object',
        metadata: {
          'video-id': snapshot.videoId,
          'session-id': snapshot.sessionId,
          generation: '1',
          'declared-size': '3',
        },
      };
    });
    expect(await reconciler.cycle()).toMatchObject({ stale: 1, completed: 0 });
    expect(await db.query('SELECT id FROM video_processing_outbox')).toEqual(
      [],
    );
    const [lease] = await db.query<{ lease_token: string }[]>(
      'SELECT lease_token FROM video_upload_sessions WHERE id=$1',
      [snapshot.sessionId],
    );
    expect(lease.lease_token).toBe(replacement!.token);
    await store.finish(replacement!.snapshot, replacement!.token);
    expect(
      await db.query('SELECT id FROM video_processing_outbox'),
    ).toHaveLength(1);
  });
  it.each(['missing', 'wrong-metadata'])(
    'should preserve frozen intent, video and full reservation on %s HEAD',
    async (kind) => {
      const old = await frozen();
      await store.defer(snapshot, old);
      await db.query(
        `INSERT INTO video_resource_reservations
      (video_id,upload_session_id,generation,device_group,writer_state,fence,projected_bytes)
      VALUES($1,$2,1,'test-device','unresolved',7,2097158)`,
        [snapshot.videoId, snapshot.sessionId],
      );
      const reservations = await db.query<unknown>(
        'SELECT * FROM video_resource_reservations',
      );
      const intent = await db.query<unknown>(
        'SELECT manifest,status,upload_id,expected_size FROM video_upload_sessions',
      );
      const video = await db.query<unknown>('SELECT * FROM videos');
      if (kind === 'missing')
        storage.headObject.mockRejectedValue(
          new StorageObjectNotFoundException(),
        );
      else
        storage.headObject.mockResolvedValue({
          key: snapshot.originalKey,
          size: 3,
          etag: 'object',
          metadata: {},
        });
      expect(await reconciler.cycle()).toMatchObject({
        completed: 0,
        retained: 1,
      });
      expect(
        await db.query(
          'SELECT manifest,status,upload_id,expected_size FROM video_upload_sessions',
        ),
      ).toEqual(intent);
      expect(
        await db.query('SELECT * FROM video_resource_reservations'),
      ).toEqual(reservations);
      expect(await db.query('SELECT * FROM videos')).toEqual(video);
      expect(await db.query('SELECT id FROM video_processing_outbox')).toEqual(
        [],
      );
      expect(storage.completeMultipart).not.toHaveBeenCalled();
      expect(storage.abortMultipart).not.toHaveBeenCalled();
      expect(storage.deleteObject).not.toHaveBeenCalled();
    },
  );
});
