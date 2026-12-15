import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { stat, statfs } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { DeleteObjectCommand, type S3Client } from '@aws-sdk/client-s3';
import {
  createTestDataSource,
  cleanAllTables,
} from '../test/create-test-data-source';
import { seedVideo, validMediaMetadata } from '../test/video-persistence';
import storageConfig from '../config/storage.config';
import { ResourceAdmissionService } from '../processing/resource-admission.service';
import {
  type ResourceTarget,
  type ReservationClaim,
} from '../processing/resource-admission.types';
import {
  StorageService,
  StorageOperationException,
} from '../storage/storage.service';
import {
  StorageTestWriters,
  publicRequest,
} from '../storage/storage-test-writers';
import { STORAGE_INTERNAL_CLIENT } from '../storage/storage.constants';
import { UploadCompletionService } from './upload-completion.service';
import { VideosModule } from './videos.module';
import { VideosService } from './videos.service';
import { UploadCreationService } from './upload-creation.service';
import { UploadCreationStoreService } from './upload-creation-store.service';
import { VIDEO_ID_FACTORY } from './videos.constants';
import type { UploadCreationResult } from './videos.types';

@Global()
@Module({
  providers: [{ provide: DataSource, useValue: {} }],
  exports: [DataSource],
})
class TestDatabaseModule {}

describe('UploadCreationService (DB + real MinIO)', () => {
  let db: DataSource;
  let module: TestingModule;
  let creation: UploadCreationService;
  let videos: VideosService;
  let storage: StorageService;
  let admission: ResourceAdmissionService;
  let store: UploadCreationStoreService;
  let targets: ResourceTarget[];
  let fixtureClaim: ReservationClaim | undefined;
  let retained = false;
  const owned = new Set<string>();
  // Only test-created completed originals are deletable by this harness. This
  // registry is never supplied to production cleanup or completion services.
  const completedOwned = new Set<string>();
  let completionUnresolved = false;
  let writers = new StorageTestWriters();
  beforeAll(async () => {
    if (storageConfig().bucket !== 'streamtube-test')
      throw new Error('Unsafe test bucket');
    const names = ['storage', 'scratch', 'fixtures', 'vm'];
    targets = [];
    const f0 = new Map<string, bigint>();
    for (const name of names) {
      const path = process.env[`SI0341_${name.toUpperCase()}_PATH`];
      if (!path)
        throw new Error('Explicit actual mount capacity paths required');
      const identity = await stat(path, { bigint: true });
      const filesystem = await statfs(path, { bigint: true });
      const available = filesystem.bavail * filesystem.bsize;
      const device = identity.dev.toString();
      f0.set(
        device,
        f0.has(device) && f0.get(device)! < available
          ? f0.get(device)!
          : available,
      );
      targets.push({
        name,
        path,
        deviceGroup: `si0341-device-${device}`,
        expectedDevice: device,
        expectedUid: 1000,
        budget: name === 'vm' ? 'vm' : 'host',
        initialAvailableBytes: available,
        otherGrowthBytes: name === 'vm' ? 1024n ** 3n : 4n * 1024n ** 3n,
      });
    }
    for (const target of targets)
      target.initialAvailableBytes = f0.get(target.expectedDevice)!;
    db = await createTestDataSource([], { synchronize: false }).initialize();
    module = await Test.createTestingModule({
      imports: [
        TestDatabaseModule,
        ConfigModule.forRoot({ isGlobal: true, load: [storageConfig] }),
        VideosModule.register(targets, { storageTarget: 'storage' }),
      ],
    })
      .overrideProvider(DataSource)
      .useValue(db)
      .compile();
    creation = module.get(UploadCreationService);
    videos = module.get(VideosService);
    storage = module.get(StorageService);
    admission = module.get(ResourceAdmissionService);
    store = module.get(UploadCreationStoreService);
  });
  beforeEach(async () => {
    if (retained)
      throw new Error('Unresolved SI0342 claim blocks further writes');
    jest.restoreAllMocks();
    await cleanAllTables(db);
    writers = new StorageTestWriters();
    // Existing harness owns bounded fault-test remote create metadata growth.
    fixtureClaim = await admission.reserveFixture('fixtures', 8n * 1024n ** 2n);
    fixtureClaim = await admission.markExternalWriter(fixtureClaim);
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    const deadline = Date.now() + 3000;
    try {
      await writers.drain(deadline);
      // SDK timeout/lease expiry is not remote Complete quiescence. If a new
      // completion test fails before durable confirmation, retain everything
      // for explicit reconciliation rather than deleting a possible original.
      if (completionUnresolved)
        throw new Error('Remote completion unresolved; retain claims');
      // Capture the fence BEFORE closure/remote reconciliation. A concurrent
      // ledger mutation must invalidate this evidence, never get relabelled.
      const reservations = await db.query<
        { id: string; fence: string; device_group: string }[]
      >(
        "SELECT id,fence,device_group FROM video_resource_reservations WHERE writer_state <> 'released'",
      );
      await writers.reconcile(
        async () => {
          const rows = await db.query<{ original_key: string }[]>(
            'SELECT original_key FROM videos',
          );
          for (const row of rows)
            if (row.original_key.startsWith('videos/'))
              owned.add(row.original_key);
          for (const key of owned) {
            for (const id of await storage.listMultipartForKey(key)) {
              await storage.abortMultipart(key, id);
              await expect(storage.listParts(key, id)).rejects.toMatchObject({
                errorCode: 'STORAGE_UPLOAD_NOT_FOUND',
              });
            }
            expect(await storage.listMultipartForKey(key)).toEqual([]);
            if (completedOwned.has(key)) {
              await module.get<S3Client>(STORAGE_INTERNAL_CLIENT).send(
                new DeleteObjectCommand({
                  Bucket: 'streamtube-test',
                  Key: key,
                }),
              );
            }
            await expect(storage.headObject(key)).rejects.toMatchObject({
              errorCode: 'STORAGE_OBJECT_NOT_FOUND',
            });
          }
        },
        async (proof) => {
          for (const row of reservations) {
            if (Date.now() >= deadline) throw new Error('Release deadline');
            const [clock] = await db.query<{ now: Date }[]>(
              'SELECT clock_timestamp() AS now',
            );
            await admission.release(
              { id: row.id, fence: row.fence, deviceGroup: row.device_group },
              {
                ...proof,
                reservation: {
                  id: row.id,
                  fence: row.fence,
                  deviceGroup: row.device_group,
                },
                observedAt: clock.now,
              },
            );
          }
          await cleanAllTables(db);
        },
        deadline,
      );
      owned.clear();
      completedOwned.clear();
      fixtureClaim = undefined;
    } catch {
      retained = true;
      throw new Error('SI0342 cleanup unknown: retained claims; no later I/O');
    }
  });
  afterAll(async () => {
    await module?.close();
    if (db?.isInitialized) await db.destroy();
  });

  async function owner() {
    const seeded = await seedVideo(db, '3');
    await db.query('DELETE FROM videos WHERE id=$1', [seeded.videoId]);
    return seeded;
  }
  async function pending(userId: string) {
    const fault = jest
      .spyOn(storage, 'createMultipart')
      .mockRejectedValueOnce(new StorageOperationException());
    const result = await creation.create(userId, {
      title: 'Clip',
      size: '3',
      filename: 'clip.mp4',
    });
    fault.mockRestore();
    return result;
  }
  async function key(videoId: string) {
    const [row] = await db.query<{ original_key: string }[]>(
      'SELECT original_key FROM videos WHERE id=$1',
      [videoId],
    );
    owned.add(row.original_key);
    return row.original_key;
  }

  // SI-03.14 real DB+MinIO cases authored offline; NOT executed. No Redis or
  // worker is imported: durable completion must not depend on either being up.
  async function uploaded() {
    const user = await owner();
    const result = await creation.create(user.userId, {
      title: 'Completion fixture',
      size: '3',
      filename: 'clip.mp4',
    });
    const objectKey = await key(result.videoId);
    const [session] = await db.query<{ upload_id: string }[]>(
      'SELECT upload_id FROM video_upload_sessions WHERE id=$1',
      [result.sessionId],
    );
    const bytes = Buffer.from('abc');
    const md5 = createHash('md5').update(bytes).digest('base64');
    const url = await storage.signPart(objectKey, session.upload_id, 1, md5, 3);
    expect(
      (await publicRequest(writers, url, 'PUT', bytes, { 'content-md5': md5 }))
        .status,
    ).toBe(200);
    const parts = (
      await storage.listParts(objectKey, session.upload_id, 1)
    ).map(({ partNumber, etag }) => ({ partNumber, etag }));
    // Completion may succeed remotely before its response is lost.
    completedOwned.add(objectKey);
    return { user, result, objectKey, parts };
  }
  it('completes real bytes and replays one durable outbox without a running broker or media consumer', async () => {
    const { user, result, objectKey, parts } = await uploaded();
    const completion = module.get(UploadCompletionService);
    completionUnresolved = true;
    expect(
      await completion.complete(
        user.userId,
        result.videoId,
        result.sessionId,
        parts,
      ),
    ).toMatchObject({ status: 'completed', videoStatus: 'processing' });
    completionUnresolved = false;
    await completion.complete(
      user.userId,
      result.videoId,
      result.sessionId,
      parts,
    );
    expect(
      await db.query(
        'SELECT id FROM video_processing_outbox WHERE video_id=$1',
        [result.videoId],
      ),
    ).toHaveLength(1);
    expect(await storage.headObject(objectKey)).toMatchObject({ size: 3 });
    await expect(
      completion.complete(user.userId, result.videoId, result.sessionId, [
        { partNumber: 1, etag: '"changed"' },
      ]),
    ).rejects.toMatchObject({ errorCode: 'UPLOAD_MANIFEST_CONFLICT' });
    expect(
      (await videos.status(user.userId, result.videoId)).streamUrl,
    ).toBeNull();
  });
  it('recovers a real successful Complete whose ACK was lost using identity HEAD', async () => {
    const { user, result, parts } = await uploaded();
    const complete: unknown = storage.completeMultipart.bind(storage);
    jest
      .spyOn(storage, 'completeMultipart')
      .mockImplementationOnce(async (...args) => {
        if (typeof complete !== 'function')
          throw new Error('Bound completion method required');
        const result: unknown = Reflect.apply(complete, undefined, args);
        await result;
        throw new StorageOperationException();
      });
    completionUnresolved = true;
    expect(
      await module
        .get(UploadCompletionService)
        .complete(user.userId, result.videoId, result.sessionId, parts),
    ).toMatchObject({ status: 'completed', videoStatus: 'processing' });
    completionUnresolved = false;
    expect(
      await db.query(
        'SELECT id FROM video_processing_outbox WHERE video_id=$1',
        [result.videoId],
      ),
    ).toHaveLength(1);
  });

  it('commits the trimmed initial title and returns it in status even after MinIO fails', async () => {
    const user = await owner();
    const fault = jest
      .spyOn(storage, 'createMultipart')
      .mockRejectedValueOnce(new StorageOperationException());
    const result = await creation.create(user.userId, {
      size: '3',
      filename: 'not-the-title.mp4',
      ...{ title: '  Initial title  ' },
    });
    fault.mockRestore();
    expect(result.status).toBe('initiating');
    const [row] = await db.query<{ title: string }[]>(
      'SELECT title FROM videos WHERE id=$1',
      [result.videoId],
    );
    expect(row.title).toBe('Initial title');
    expect(await videos.status(user.userId, result.videoId)).toMatchObject({
      title: 'Initial title',
      status: 'draft',
    });
  });

  it('commits generation1 geometry/deadline and full capacity BEFORE remote create outside every DB transaction', async () => {
    const user = await owner();
    const actualCreate = storage.createMultipart.bind(
      storage,
    ) as StorageService['createMultipart'];
    jest
      .spyOn(storage, 'createMultipart')
      .mockImplementation(async (objectKey, metadata) => {
        const [row] = await db.query<Record<string, unknown>[]>(
          `SELECT v.status AS video_status,v.generation,s.status,s.expected_size,s.part_size,s.part_count,
         EXTRACT(EPOCH FROM s.expires_at-s.created_at)::integer AS lifetime,r.projected_bytes,r.writer_state
         FROM videos v JOIN video_upload_sessions s ON s.video_id=v.id
         JOIN video_resource_reservations r ON r.upload_session_id=s.id WHERE v.original_key=$1`,
          [objectKey],
        );
        expect(row).toEqual({
          video_status: 'draft',
          generation: 1,
          status: 'initiating',
          expected_size: '10000000000',
          part_size: 67108864,
          part_count: 150,
          lifetime: 86400,
          projected_bytes: '20002097152',
          writer_state: 'unresolved',
        });
        // Independent lock probe must succeed while remote operation is pending.
        await db.transaction(async (manager) => {
          await manager.query("SET LOCAL lock_timeout='100ms'");
          await manager.query(
            'SELECT s.id FROM video_upload_sessions s JOIN videos v ON v.id=s.video_id WHERE v.original_key=$1 FOR UPDATE OF s',
            [objectKey],
          );
        });
        return await actualCreate(objectKey, metadata);
      });
    const result = await creation.create(user.userId, {
      size: '10000000000',
      title: 'Large video',
      filename: 'large.mp4',
    });
    expect(result).toMatchObject({
      status: 'uploading',
      videoStatus: 'draft',
      partCount: 150,
      location: `/videos/${result.videoId}`,
    });
    expect(result.videoId).toMatch(/^[a-f0-9-]{36}$/);
    expect(await videos.status(user.userId, result.videoId)).toMatchObject({
      size: '10000000000',
      generation: 1,
      streamUrl: null,
      metadata: null,
    });
  });

  it('keeps recoverable IDs after lost ACK and adopts the same remote upload after process-context restart', async () => {
    const user = await owner();
    const actualCreate = storage.createMultipart.bind(
      storage,
    ) as StorageService['createMultipart'];
    let remoteId = '';
    jest
      .spyOn(storage, 'createMultipart')
      .mockImplementationOnce(async (objectKey, metadata) => {
        owned.add(objectKey);
        remoteId = await actualCreate(objectKey, metadata);
        throw new StorageOperationException();
      });
    const result = await creation.create(user.userId, {
      title: 'Clip',
      size: '3',
      filename: 'clip.mp4',
    });
    expect(result.status).toBe('initiating');
    expect(
      (await videos.status(user.userId, result.videoId)).uploadSession?.status,
    ).toBe('initiating');
    // Fresh DI context shares only durable DB/storage state, not service memory.
    const restarted = await Test.createTestingModule({
      imports: [
        TestDatabaseModule,
        ConfigModule.forRoot({ isGlobal: true, load: [storageConfig] }),
        VideosModule.register(targets, { storageTarget: 'storage' }),
      ],
    })
      .overrideProvider(DataSource)
      .useValue(db)
      .compile();
    let resumed: UploadCreationResult;
    try {
      resumed = await restarted
        .get(UploadCreationService)
        .resume(user.userId, result.videoId, result.sessionId);
    } finally {
      await restarted.close();
    }
    expect(resumed.status).toBe('uploading');
    const [session] = await db.query<{ upload_id: string }[]>(
      'SELECT upload_id FROM video_upload_sessions WHERE id=$1',
      [result.sessionId],
    );
    expect(session.upload_id).toBe(remoteId);
    expect(
      await storage.listMultipartForKey(await key(result.videoId)),
    ).toEqual([remoteId]);
    expect(
      (await creation.resume(user.userId, result.videoId, result.sessionId))
        .status,
    ).toBe('uploading');
  });

  it('empty/failed discovery retains uncertainty and never starts a second multipart', async () => {
    const user = await owner();
    const result = await pending(user.userId);
    const createSpy = jest.spyOn(storage, 'createMultipart');
    await expect(
      creation.resume(user.userId, result.videoId, result.sessionId),
    ).rejects.toMatchObject({ errorCode: 'STORAGE_UNAVAILABLE' });
    expect(createSpy).not.toHaveBeenCalled();
    const [row] = await db.query<
      { lease_token: string | null; writer_state: string }[]
    >(
      'SELECT s.lease_token,r.writer_state FROM video_upload_sessions s JOIN video_resource_reservations r ON r.upload_session_id=s.id WHERE s.id=$1',
      [result.sessionId],
    );
    expect(row.lease_token).not.toBeNull();
    expect(row.writer_state).toBe('unresolved');
  });

  it('recovers expired admission lease without releasing or double reserving the stale writer', async () => {
    const user = await owner();
    const result = await pending(user.userId);
    const objectKey = await key(result.videoId);
    const id = await storage.createMultipart(objectKey, { generation: '1' });
    await db.query(
      "UPDATE video_resource_reservations SET lease_until=now()-interval '1 minute' WHERE upload_session_id=$1",
      [result.sessionId],
    );
    expect(
      (await creation.resume(user.userId, result.videoId, result.sessionId))
        .status,
    ).toBe('uploading');
    const [row] = await db.query<{ count: string; writer_state: string }[]>(
      'SELECT count(*)::text AS count,min(writer_state) AS writer_state FROM video_resource_reservations WHERE upload_session_id=$1',
      [result.sessionId],
    );
    expect(row).toEqual({ count: '1', writer_state: 'unresolved' });
    expect(await storage.listMultipartForKey(objectKey)).toEqual([id]);
  });

  it('capacity denial performs no remote I/O and restored actual capacity resumes the same committed resource', async () => {
    const user = await owner();
    const target = targets.find((entry) => entry.name === 'storage')!;
    const saved = target.otherGrowthBytes;
    // All aliases share the same budget. Changing the configured services
    // envelope tests denial without filling disk or pretending overlay is data.
    const peers = targets.filter(
      (entry) => entry.deviceGroup === target.deviceGroup,
    );
    for (const peer of peers)
      peer.otherGrowthBytes = target.initialAvailableBytes;
    const remote = jest.spyOn(storage, 'createMultipart');
    const result = await creation.create(user.userId, {
      title: 'Clip',
      size: '3',
      filename: 'clip.mp4',
    });
    expect(result.status).toBe('initiating');
    expect(remote).not.toHaveBeenCalled();
    for (const peer of peers) peer.otherGrowthBytes = saved;
    expect(
      (await creation.resume(user.userId, result.videoId, result.sessionId))
        .status,
    ).toBe('uploading');
  });

  it('lost DB finalize after real create retains durable intent for the same upload ID', async () => {
    const user = await owner();
    jest
      .spyOn(store, 'finish')
      .mockRejectedValueOnce(new Error('injected DB finalize failure'));
    const result = await creation.create(user.userId, {
      title: 'Clip',
      size: '3',
      filename: 'clip.mp4',
    });
    expect(result.status).toBe('initiating');
    const objectKey = await key(result.videoId);
    const ids = await storage.listMultipartForKey(objectKey);
    expect(ids).toHaveLength(1);
    expect(
      (await creation.resume(user.userId, result.videoId, result.sessionId))
        .status,
    ).toBe('uploading');
    expect(await storage.listMultipartForKey(objectKey)).toEqual(ids);
  });

  it('cleans duplicate orphan IDs only after winner CAS and never affects a prefix sibling', async () => {
    const user = await owner();
    const result = await pending(user.userId);
    const objectKey = await key(result.videoId);
    const first = await storage.createMultipart(objectKey, {});
    const second = await storage.createMultipart(objectKey, {});
    const sibling = objectKey + '/sibling';
    owned.add(sibling);
    const siblingId = await storage.createMultipart(sibling, {});
    expect(
      (await creation.resume(user.userId, result.videoId, result.sessionId))
        .status,
    ).toBe('uploading');
    const [row] = await db.query<{ upload_id: string }[]>(
      'SELECT upload_id FROM video_upload_sessions WHERE id=$1',
      [result.sessionId],
    );
    expect([first, second]).toContain(row.upload_id);
    expect(await storage.listMultipartForKey(objectKey, 1)).toEqual([
      row.upload_id,
    ]);
    expect(await storage.listMultipartForKey(sibling)).toEqual([siblingId]);
  });

  it('precommit session failure rolls back video and never calls remote create', async () => {
    const user = await owner();
    const candidate = randomUUID();
    const testModule = await Test.createTestingModule({
      providers: [
        UploadCreationStoreService,
        { provide: DataSource, useValue: db },
        {
          provide: VIDEO_ID_FACTORY,
          useValue: jest
            .fn()
            .mockReturnValueOnce(candidate)
            .mockReturnValueOnce('not-a-uuid'),
        },
      ],
    }).compile();
    try {
      await expect(
        testModule
          .get(UploadCreationStoreService)
          .createDraft(user.channelId, '3', 'Clip'),
      ).rejects.toMatchObject({ code: '22P02' });
      expect(await db.getRepository('videos').countBy({ id: candidate })).toBe(
        0,
      );
    } finally {
      await testModule.close();
    }
  });

  it('retries failed duplicate cleanup after winner commit and keeps the unresolved reservation', async () => {
    const user = await owner();
    const result = await pending(user.userId);
    const objectKey = await key(result.videoId);
    await storage.createMultipart(objectKey, {});
    await storage.createMultipart(objectKey, {});
    jest
      .spyOn(storage, 'abortMultipart')
      .mockRejectedValueOnce(new StorageOperationException());
    await expect(
      creation.resume(user.userId, result.videoId, result.sessionId),
    ).rejects.toMatchObject({ errorCode: 'STORAGE_UNAVAILABLE' });
    const [session] = await db.query<{ upload_id: string; status: string }[]>(
      'SELECT upload_id,status FROM video_upload_sessions WHERE id=$1',
      [result.sessionId],
    );
    expect(session.status).toBe('uploading');
    expect(await storage.listMultipartForKey(objectKey)).toHaveLength(2);
    await creation.resume(user.userId, result.videoId, result.sessionId);
    expect(await storage.listMultipartForKey(objectKey)).toEqual([
      session.upload_id,
    ]);
    const [reservation] = await db.query<{ writer_state: string }[]>(
      'SELECT writer_state FROM video_resource_reservations WHERE upload_session_id=$1',
      [result.sessionId],
    );
    expect(reservation.writer_state).toBe('unresolved');
  });

  it('bounded identity collision exhaustion leaves no new resource and performs no external create', async () => {
    const user = await owner();
    const existing = await pending(user.userId);
    const factory = jest.fn().mockReturnValue(existing.videoId);
    const isolated = await Test.createTestingModule({
      providers: [
        UploadCreationStoreService,
        { provide: DataSource, useValue: db },
        { provide: VIDEO_ID_FACTORY, useValue: factory },
      ],
    }).compile();
    try {
      await expect(
        isolated
          .get(UploadCreationStoreService)
          .createDraft(user.channelId, '3', 'Clip'),
      ).rejects.toMatchObject({ errorCode: 'STORAGE_UNAVAILABLE' });
      expect(factory).toHaveBeenCalledTimes(10);
      expect(await db.getRepository('videos').count()).toBe(1);
    } finally {
      await isolated.close();
    }
  });

  it('retries a real UUID collision in a fresh transaction, not an aborted PG transaction', async () => {
    const user = await owner();
    const existing = await creation.create(user.userId, {
      title: 'Clip',
      size: '3',
      filename: 'clip.mp4',
    });
    const next = randomUUID();
    const factory = jest
      .fn()
      .mockReturnValueOnce(existing.videoId)
      .mockReturnValueOnce(randomUUID())
      .mockReturnValueOnce(next)
      .mockReturnValueOnce(randomUUID());
    const testModule = await Test.createTestingModule({
      providers: [
        UploadCreationStoreService,
        { provide: DataSource, useValue: db },
        { provide: VIDEO_ID_FACTORY, useValue: factory },
      ],
    }).compile();
    try {
      const created = await testModule
        .get(UploadCreationStoreService)
        .createDraft(user.channelId, '3', 'Clip');
      expect(created.videoId).toBe(next);
      expect(factory).toHaveBeenCalledTimes(4);
    } finally {
      await testModule.close();
    }
  });

  it('deliberate repeated create produces distinct resources and stable unique identities', async () => {
    const user = await owner();
    const a = await creation.create(user.userId, {
      title: 'First clip',
      size: '3',
      filename: 'same.mp4',
    });
    const b = await creation.create(user.userId, {
      title: 'Second clip',
      size: '3',
      filename: 'same.mp4',
    });
    expect(a.videoId).not.toBe(b.videoId);
    expect(a.sessionId).not.toBe(b.sessionId);
    expect(await key(a.videoId)).not.toBe(await key(b.videoId));
  });

  it('owner binding, nonowner and missing IDs share404 before storage; expired or finalized owner state is409', async () => {
    const user = await owner();
    const other = await owner();
    const result = await pending(user.userId);
    const otherResult = await pending(other.userId);
    const remote = jest.spyOn(storage, 'listMultipartForKey');
    for (const [userId, videoId, sessionId] of [
      [other.userId, result.videoId, result.sessionId],
      [user.userId, randomUUID(), result.sessionId],
      [user.userId, result.videoId, otherResult.sessionId],
      [user.userId, 'not-a-uuid', result.sessionId],
      [user.userId, result.videoId, 'not-a-uuid'],
    ])
      await expect(
        creation.resume(userId, videoId, sessionId),
      ).rejects.toMatchObject({
        errorCode: 'VIDEO_NOT_FOUND',
        httpStatus: 404,
      });
    expect(remote).not.toHaveBeenCalled();
    await db.query(
      "UPDATE video_upload_sessions SET status='aborting' WHERE id=$1",
      [result.sessionId],
    );
    await expect(
      creation.resume(user.userId, result.videoId, result.sessionId),
    ).rejects.toMatchObject({
      errorCode: 'UPLOAD_STATE_CONFLICT',
      httpStatus: 409,
    });
    await expect(
      videos.status(other.userId, result.videoId),
    ).rejects.toMatchObject({ errorCode: 'VIDEO_NOT_FOUND' });
  });

  it('concurrent claims have one winner, stale CAS cannot replace or abort its remote upload', async () => {
    const user = await owner();
    const result = await pending(user.userId);
    const snapshot = await videos.ownedSession(
      user.userId,
      result.videoId,
      result.sessionId,
    );
    const results = await Promise.all([
      store.claim(snapshot),
      store.claim(snapshot),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    const winner = results.find(Boolean)!;
    expect(await store.finish(snapshot, randomUUID(), 'stale-id')).toBe(false);
    expect(await store.finish(snapshot, winner.token, 'winner-id')).toBe(true);
    expect(await store.finish(snapshot, winner.token, 'late-id')).toBe(false);
  });

  it('owner of a stale generation receives409, while a nonowner still receives404', async () => {
    const user = await owner();
    const other = await owner();
    const result = await pending(user.userId);
    await db.query('UPDATE videos SET generation=2 WHERE id=$1', [
      result.videoId,
    ]);
    await expect(
      creation.resume(user.userId, result.videoId, result.sessionId),
    ).rejects.toMatchObject({
      errorCode: 'UPLOAD_STATE_CONFLICT',
      httpStatus: 409,
    });
    await expect(
      creation.resume(other.userId, result.videoId, result.sessionId),
    ).rejects.toMatchObject({ errorCode: 'VIDEO_NOT_FOUND', httpStatus: 404 });
  });

  it('a stale generation cannot renew the initiation lease or finalize a remote result', async () => {
    const user = await owner();
    const result = await pending(user.userId);
    const snapshot = await videos.ownedSession(
      user.userId,
      result.videoId,
      result.sessionId,
    );
    const lease = (await store.claim(snapshot))!;
    await db.query('UPDATE videos SET generation=2 WHERE id=$1', [
      result.videoId,
    ]);
    await expect(store.heartbeat(snapshot, lease.token)).rejects.toMatchObject({
      errorCode: 'STORAGE_UNAVAILABLE',
    });
    expect(await store.finish(snapshot, lease.token, 'stale-result')).toBe(
      false,
    );
  });

  it('absolute expiry prevents remote recovery without extending the original deadline', async () => {
    const user = await owner();
    const result = await pending(user.userId);
    await db.query(
      "UPDATE video_upload_sessions SET created_at=now()-interval '25 hours',expires_at=now()-interval '1 hour' WHERE id=$1",
      [result.sessionId],
    );
    const remote = jest.spyOn(storage, 'listMultipartForKey');
    await expect(
      creation.resume(user.userId, result.videoId, result.sessionId),
    ).rejects.toMatchObject({
      errorCode: 'UPLOAD_STATE_CONFLICT',
      httpStatus: 409,
    });
    expect(remote).not.toHaveBeenCalled();
    expect(
      (await videos.status(user.userId, result.videoId)).uploadSession?.status,
    ).toBe('initiating');
  });

  it('real discovery paginates exact-key duplicate IDs without including a prefix sibling', async () => {
    const user = await owner();
    const result = await pending(user.userId);
    const objectKey = await key(result.videoId);
    const ids = [
      await storage.createMultipart(objectKey, {}),
      await storage.createMultipart(objectKey, {}),
    ];
    const sibling = `${objectKey}/sibling`;
    owned.add(sibling);
    await storage.createMultipart(sibling, {});
    expect((await storage.listMultipartForKey(objectKey, 1)).sort()).toEqual(
      ids.sort(),
    );
  });

  it('explicit status projection never emits private fields, arbitrary JSON tags, reservations or signed URLs', async () => {
    const user = await owner();
    const result = await pending(user.userId);
    const metadata = {
      original: validMediaMetadata(),
      playback: validMediaMetadata(),
    };
    await db.query(
      `UPDATE videos SET status='ready',duration=5,metadata=$2,playback_key='private-playback',thumbnail_key='private-jpeg',
      playback_size=3,original_sha256=$3,processing_fence=1 WHERE id=$1`,
      [result.videoId, metadata, 'a'.repeat(64)],
    );
    const status = await videos.status(user.userId, result.videoId);
    expect(Object.keys(status).sort()).toEqual(
      [
        'id',
        'title',
        'status',
        'generation',
        'size',
        'duration',
        'metadata',
        'failureCode',
        'createdAt',
        'updatedAt',
        'uploadSession',
        'streamUrl',
        'downloadUrl',
        'thumbnailUrl',
      ].sort(),
    );
    expect(status.streamUrl).toBe(`/videos/${result.videoId}/stream`);
    expect(JSON.stringify(status)).not.toMatch(
      /private-|original_key|upload_id|lease_|reservation|bucket|X-Amz|tags/,
    );
    expect(status.uploadSession).toEqual({
      id: result.sessionId,
      status: 'initiating',
      expiresAt: result.expiresAt,
    });
  });
});
