import { Test, type TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { randomUUID } from 'node:crypto';
import {
  createTestDataSource,
  cleanAllTables,
} from '../test/create-test-data-source';
import { seedVideo, seedSession } from '../test/video-persistence';
import { UploadControlStoreService } from './upload-control-store.service';
import type { UploadSnapshot } from './videos.types';

describe('UploadControlStoreService (real PostgreSQL)', () => {
  let db: DataSource;
  let module: TestingModule;
  let store: UploadControlStoreService;
  let snapshot: UploadSnapshot;
  beforeAll(async () => {
    db = await createTestDataSource([], { synchronize: false }).initialize();
    module = await Test.createTestingModule({
      providers: [
        UploadControlStoreService,
        { provide: DataSource, useValue: db },
      ],
    }).compile();
    store = module.get(UploadControlStoreService);
  });
  beforeEach(async () => {
    await cleanAllTables(db);
    const video = await seedVideo(db, '3');
    const sessionId = await seedSession(db, video.videoId, '3');
    await db.query(
      "UPDATE video_upload_sessions SET status='uploading',upload_id='private-id' WHERE id=$1",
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

  it('serializes signing against abort and rejects a stale finish token', async () => {
    const first = await store.claim(snapshot);
    expect(first?.uploadId).toBe('private-id');
    await expect(store.claim(snapshot, true)).rejects.toMatchObject({
      errorCode: 'STORAGE_UNAVAILABLE',
    });
    await expect(store.finish(snapshot, randomUUID())).rejects.toMatchObject({
      errorCode: 'UPLOAD_STATE_CONFLICT',
    });
    await store.finish(snapshot, first!.token);
    expect(await store.claim(snapshot, true)).toMatchObject({ signed: false });
  });
  it('keeps initiating ambiguity on every abort retry', async () => {
    await db.query(
      "UPDATE video_upload_sessions SET status='initiating',upload_id=NULL,lease_token=$2 WHERE id=$1",
      [snapshot.sessionId, randomUUID()],
    );
    const first = await store.claim(snapshot, true);
    expect(first?.uncertainInitiation).toBe(true);
    await store.defer(snapshot, first!.token);
    expect((await store.claim(snapshot, true))?.uncertainInitiation).toBe(true);
  });
  it('does not allow signing or finishing after absolute expiry', async () => {
    const first = await store.claim(snapshot);
    await db.query(
      "UPDATE video_upload_sessions SET created_at=created_at-interval '25 hours',expires_at=expires_at-interval '25 hours' WHERE id=$1",
      [snapshot.sessionId],
    );
    await expect(store.finish(snapshot, first!.token)).rejects.toMatchObject({
      errorCode: 'UPLOAD_STATE_CONFLICT',
    });
    await store.defer(snapshot, first!.token);
    await expect(store.claim(snapshot)).rejects.toMatchObject({
      errorCode: 'UPLOAD_STATE_CONFLICT',
    });
  });
  it('retains the video and returns idempotent terminal abort without touching reservations', async () => {
    const first = await store.claim(snapshot, true);
    await store.finish(snapshot, first!.token, true);
    expect(await store.claim(snapshot, true)).toBeNull();
    expect(
      await db.query('SELECT id FROM videos WHERE id=$1', [snapshot.videoId]),
    ).toHaveLength(1);
  });
});
