import { Test, type TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import {
  cleanAllTables,
  createTestDataSource,
} from '../test/create-test-data-source';
import { seedVideo, validMediaMetadata } from '../test/video-persistence';
import {
  ProcessingExecutionStoreService,
  type ExecutionClaim,
} from './processing-execution-store.service';
import {
  LeanProcessingFinalizerService,
  type LeanProcessingResult,
} from './lean-processing-finalizer.service';

// Authored first, NOT executed. Uses an already migrated disposable database;
// no schema synchronization, generated migration or runtime acceptance implied.
describe('LeanProcessingFinalizerService (PostgreSQL)', () => {
  let db: DataSource;
  let module: TestingModule;
  let service: LeanProcessingFinalizerService;
  let claim: ExecutionClaim;
  let result: LeanProcessingResult;
  beforeAll(async () => {
    db = await createTestDataSource([], { synchronize: false }).initialize();
    module = await Test.createTestingModule({
      providers: [
        LeanProcessingFinalizerService,
        ProcessingExecutionStoreService,
        { provide: DataSource, useValue: db },
      ],
    }).compile();
    service = module.get(LeanProcessingFinalizerService);
  });
  beforeEach(async () => {
    await cleanAllTables(db);
    const { videoId } = await seedVideo(db, '3');
    const payload = {
      version: 1 as const,
      outboxId: randomUUID(),
      videoId,
      generation: 1,
      originalKey: `original/${videoId}`,
    };
    await db.query("UPDATE videos SET status='processing' WHERE id=$1", [
      videoId,
    ]);
    await db.query(
      'INSERT INTO video_processing_outbox(id,video_id,generation,payload) VALUES($1,$2,1,$3::jsonb)',
      [payload.outboxId, videoId, JSON.stringify(payload)],
    );
    claim = (await module.get(ProcessingExecutionStoreService).claim(payload))!;
    const prefix = `processed/${videoId}/g1/f${claim.fence}/a${claim.attempt}/${randomUUID()}`;
    result = {
      claim,
      originalBytes: 3,
      playbackBytes: 19,
      thumbnailBytes: 7,
      sha256: 'a'.repeat(64),
      playbackKey: `${prefix}/playback.mp4`,
      thumbnailKey: `${prefix}/thumbnail.jpg`,
      metadata: {
        original: validMediaMetadata(),
        playback: validMediaMetadata(),
      },
    };
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    await cleanAllTables(db);
  });
  afterAll(async () => {
    await module?.close();
    if (db?.isInitialized) await db.destroy();
  });

  it('should atomically commit ready and terminal outbox and allow exact replay', async () => {
    await service.finalize(result);
    const [video] = await db.query<{ status: string; playback_key: string }[]>(
      'SELECT status,playback_key FROM videos WHERE id=$1',
      [claim.payload.videoId],
    );
    expect(video).toEqual({
      status: 'ready',
      playback_key: result.playbackKey,
    });
    await expect(service.finalize(result)).resolves.toBeUndefined();
  });
  it.each(['fence', 'attempt', 'lease'] as const)(
    'should reject stale %s',
    async (field) => {
      if (field === 'fence')
        await db.query(
          'UPDATE videos SET processing_fence=processing_fence+1 WHERE id=$1',
          [claim.payload.videoId],
        );
      if (field === 'attempt')
        await db.query(
          'UPDATE video_processing_outbox SET execution_attempts=execution_attempts+1 WHERE id=$1',
          [claim.payload.outboxId],
        );
      if (field === 'lease')
        await db.query(
          "UPDATE videos SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",
          [claim.payload.videoId],
        );
      await expect(service.finalize(result)).rejects.toThrow();
      const [video] = await db.query<{ status: string }[]>(
        'SELECT status FROM videos WHERE id=$1',
        [claim.payload.videoId],
      );
      expect(video.status).toBe('processing');
    },
  );
  it('should reject incompatible metadata without marking ready', async () => {
    result.metadata.playback!.videoCodec = 'vp9';
    await expect(service.finalize(result)).rejects.toThrow();
  });
});
