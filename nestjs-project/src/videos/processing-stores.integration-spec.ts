import { Test, type TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import {
  cleanAllTables,
  createTestDataSource,
} from '../test/create-test-data-source';
import { seedVideo, validMediaMetadata } from '../test/video-persistence';
import { ProcessingOutboxStoreService } from './processing-outbox-store.service';
import { ProcessingExecutionStoreService } from './processing-execution-store.service';
import type { ProcessingPayload } from './entities/processing-outbox.entity';

// Source only: requires migrated disposable PostgreSQL; NEVER executed offline.
describe('processing intent stores (real PostgreSQL)', () => {
  let db: DataSource;
  let module: TestingModule;
  let relay: ProcessingOutboxStoreService;
  let execution: ProcessingExecutionStoreService;
  let payload: ProcessingPayload;
  beforeAll(async () => {
    db = await createTestDataSource([], { synchronize: false }).initialize();
    module = await Test.createTestingModule({
      providers: [
        ProcessingOutboxStoreService,
        ProcessingExecutionStoreService,
        { provide: DataSource, useValue: db },
      ],
    }).compile();
    relay = module.get(ProcessingOutboxStoreService);
    execution = module.get(ProcessingExecutionStoreService);
  });
  beforeEach(async () => {
    await cleanAllTables(db);
    const { videoId } = await seedVideo(db, '3');
    payload = {
      version: 1,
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
  });
  afterEach(async () => {
    await cleanAllTables(db);
  });
  afterAll(async () => {
    await module?.close();
    if (db?.isInitialized) await db.destroy();
  });
  it('should use exclusive short claims, reject stale tokens, and repair dispatched intent without resetting budget', async () => {
    const first = await relay.claim();
    expect(first).not.toBeNull();
    expect(await relay.claim()).toBeNull();
    await relay.dispatched(first!);
    await db.query(
      "UPDATE video_processing_outbox SET available_at=clock_timestamp()-interval '1 second',execution_attempts=2 WHERE id=$1",
      [payload.outboxId],
    );
    const repair = await relay.claim();
    expect(repair?.payload).toEqual(payload);
    await expect(relay.dispatched(first!)).rejects.toThrow();
    const [row] = await db.query<{ execution_attempts: number }[]>(
      'SELECT execution_attempts FROM video_processing_outbox WHERE id=$1',
      [payload.outboxId],
    );
    expect(row.execution_attempts).toBe(2);
  });
  it('should skip a locked intent instead of blocking another dispatcher', async () => {
    const runner = db.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      await runner.query(
        'SELECT id FROM video_processing_outbox WHERE id=$1 FOR UPDATE',
        [payload.outboxId],
      );
      expect(await relay.claim()).toBeNull();
    } finally {
      await runner.rollbackTransaction();
      await runner.release();
    }
  });
  it('should accept a broker confirmation racing a terminal execution without reopening the intent', async () => {
    const claim = await relay.claim();
    const running = await execution.claim(payload);
    await execution.fail(running!, 'MEDIA_UNSUPPORTED', true);
    await expect(relay.dispatched(claim!)).resolves.toBeUndefined();
    expect(await relay.claim()).toBeNull();
  });
  it('should serialize execution claims and fence a crashed execution after lease expiry', async () => {
    const first = await execution.claim(payload);
    expect(first?.attempt).toBe(1);
    expect(await execution.claim(payload)).toBeNull();
    await db.query(
      "UPDATE videos SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",
      [payload.videoId],
    );
    const second = await execution.claim(payload);
    expect(BigInt(second!.fence)).toBeGreaterThan(BigInt(first!.fence));
    await expect(execution.heartbeat(first!)).rejects.toThrow();
    await expect(
      execution.fail(first!, 'PROCESSING_TRANSIENT', false),
    ).rejects.toThrow();
    await execution.heartbeat(second!);
  });
  it('should preflight the complete durable binding without spending budget or changing a fence', async () => {
    for (const mismatch of [
      { outboxId: randomUUID() },
      { videoId: randomUUID() },
      { originalKey: 'foreign/object' },
      { generation: 2 },
    ]) {
      expect(await execution.preflight({ ...payload, ...mismatch })).toBe(
        'invalid',
      );
    }
    expect(await execution.preflight(payload)).toBe('runnable');
    expect(await execution.preflight(payload)).toBe('runnable');
    const [row] = await db.query<
      { execution_attempts: number; processing_fence: string }[]
    >(
      'SELECT o.execution_attempts,v.processing_fence FROM video_processing_outbox o JOIN videos v ON v.id=o.video_id WHERE o.id=$1',
      [payload.outboxId],
    );
    expect(row).toEqual({ execution_attempts: 0, processing_fence: '0' });
  });
  it('should reconcile fifth-crash exhaustion in preflight without requesting a media permit or releasing reservations', async () => {
    await db.query(
      'UPDATE video_processing_outbox SET execution_attempts=5 WHERE id=$1',
      [payload.outboxId],
    );
    await db.query(
      "UPDATE videos SET processing_fence=5,lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",
      [payload.videoId],
    );
    const before = await db.query<unknown>(
      'SELECT * FROM video_resource_reservations',
    );
    expect(await execution.preflight(payload)).toBe('exhausted');
    expect(await execution.preflight(payload)).toBe('terminal');
    const [row] = await db.query<
      {
        execution_attempts: number;
        processing_fence: string;
        failure_code: string;
        terminal_at: Date | null;
      }[]
    >(
      'SELECT o.execution_attempts,o.terminal_at,v.processing_fence,v.failure_code FROM video_processing_outbox o JOIN videos v ON v.id=o.video_id WHERE o.id=$1',
      [payload.outboxId],
    );
    expect(row).toMatchObject({
      execution_attempts: 5,
      processing_fence: '6',
      failure_code: 'PROCESSING_EXHAUSTED',
    });
    expect(row.terminal_at).not.toBeNull();
    expect(await db.query('SELECT * FROM video_resource_reservations')).toEqual(
      before,
    );
  });
  it('should distinguish live leases and not-due work and revalidate a runnable preflight under the claim lock', async () => {
    expect(await execution.preflight(payload)).toBe('runnable');
    const first = await execution.claim(payload);
    expect(await execution.preflight(payload)).toBe('stale');
    expect(await execution.claim(payload)).toBeNull();
    await execution.fail(first!, 'PROCESSING_TRANSIENT', false);
    expect(await execution.preflight(payload)).toBe('not-due');
    await db.query(
      'UPDATE video_processing_outbox SET execution_attempts=5 WHERE id=$1',
      [payload.outboxId],
    );
    // Exhaustion reconciliation must not wait for next_attempt_at or admission.
    expect(await execution.preflight(payload)).toBe('exhausted');
  });
  it('should allow at most five durable executions across redispatch and crash recovery and terminalize exhaustion', async () => {
    for (let attempt = 1; attempt <= 5; attempt++) {
      const claim = await execution.claim(payload);
      expect(claim?.attempt).toBe(attempt);
      await db.query(
        "UPDATE videos SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",
        [payload.videoId],
      );
    }
    expect(await execution.claim(payload)).toBeNull();
    const [row] = await db.query<
      { execution_attempts: number; terminal_at: Date; status: string }[]
    >(
      'SELECT o.execution_attempts,o.terminal_at,v.status FROM video_processing_outbox o JOIN videos v ON v.id=o.video_id WHERE o.id=$1',
      [payload.outboxId],
    );
    expect(row.execution_attempts).toBe(5);
    expect(row.terminal_at).not.toBeNull();
    expect(row.status).toBe('failed');
    expect(await relay.claim()).toBeNull();
  });
  it('should persist retry time, prohibit early execution and never reset execution attempts', async () => {
    const claim = await execution.claim(payload);
    await execution.fail(claim!, 'PROCESSING_TRANSIENT', false);
    expect(await execution.claim(payload)).toBeNull();
    expect(await relay.claim()).toBeNull();
    await db.query(
      "UPDATE video_processing_outbox SET next_attempt_at=clock_timestamp()-interval '1 second',available_at=clock_timestamp()-interval '1 second' WHERE id=$1",
      [payload.outboxId],
    );
    expect((await execution.claim(payload))?.attempt).toBe(2);
  });
  it('should exclude terminal and active processing leases from broker repair and preserve unrelated reservations', async () => {
    const claim = await execution.claim(payload);
    expect(await relay.claim()).toBeNull();
    const before = await db.query<unknown>(
      'SELECT * FROM video_resource_reservations',
    );
    await execution.fail(claim!, 'MEDIA_UNSUPPORTED', true);
    expect(await relay.claim()).toBeNull();
    expect(await db.query('SELECT * FROM video_resource_reservations')).toEqual(
      before,
    );
  });
  it('should refuse mismatched durable identities and never create ready from a queue ACK', async () => {
    expect(
      await execution.claim({ ...payload, originalKey: 'other' }),
    ).toBeNull();
    const claim = await execution.claim(payload);
    await expect(execution.assertAcknowledged(claim!)).rejects.toThrow();
    await execution.fail(claim!, 'MEDIA_UNSUPPORTED', true);
    expect(await execution.claim(payload)).toBeNull();
    await expect(execution.assertAcknowledged(claim!)).resolves.toBeUndefined();
    // A final renewal racing a committed terminal result is not ownership loss.
    await expect(execution.heartbeat(claim!)).resolves.toBeUndefined();
  });

  it('should reject an old generation even if its fence equals the current generation fence', async () => {
    const old = await execution.claim(payload);
    await db.query('UPDATE videos SET generation=2 WHERE id=$1', [
      payload.videoId,
    ]);
    const before = await db.query<unknown>('SELECT * FROM videos WHERE id=$1', [
      payload.videoId,
    ]);
    await expect(execution.heartbeat(old!)).rejects.toThrow();
    await expect(
      execution.fail(old!, 'PROCESSING_TRANSIENT', false),
    ).rejects.toThrow();
    await expect(execution.assertAcknowledged(old!)).rejects.toThrow();
    expect(
      await db.query('SELECT * FROM videos WHERE id=$1', [payload.videoId]),
    ).toEqual(before);
  });

  it('should reject an expired execution lease without a replacement claim and preserve its retry budget', async () => {
    const claim = await execution.claim(payload);
    await db.query(
      "UPDATE videos SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",
      [payload.videoId],
    );
    const before = await db.query<unknown>('SELECT * FROM videos WHERE id=$1', [
      payload.videoId,
    ]);
    const intent = await db.query<unknown>(
      'SELECT * FROM video_processing_outbox WHERE id=$1',
      [payload.outboxId],
    );
    await expect(execution.heartbeat(claim!)).rejects.toThrow();
    await expect(
      execution.fail(claim!, 'PROCESSING_TRANSIENT', false),
    ).rejects.toThrow();
    await expect(execution.assertAcknowledged(claim!)).rejects.toThrow();
    expect(
      await db.query('SELECT * FROM videos WHERE id=$1', [payload.videoId]),
    ).toEqual(before);
    expect(
      await db.query('SELECT * FROM video_processing_outbox WHERE id=$1', [
        payload.outboxId,
      ]),
    ).toEqual(intent);
  });

  it('should leave a newer terminal winner and reservations unchanged when an old execution reports failure', async () => {
    const old = await execution.claim(payload);
    await db.query(
      "UPDATE videos SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",
      [payload.videoId],
    );
    const winner = await execution.claim(payload);
    await execution.fail(winner!, 'MEDIA_UNSUPPORTED', true);
    await db.query(
      "INSERT INTO video_resource_reservations(video_id,device_group,writer_state,projected_bytes) VALUES($1,'offline-characterization','unresolved',123)",
      [payload.videoId],
    );
    const before = await db.query<unknown>('SELECT * FROM videos WHERE id=$1', [
      payload.videoId,
    ]);
    const intent = await db.query<unknown>(
      'SELECT * FROM video_processing_outbox WHERE id=$1',
      [payload.outboxId],
    );
    const reservations = await db.query<unknown>(
      'SELECT * FROM video_resource_reservations WHERE video_id=$1',
      [payload.videoId],
    );
    await expect(
      execution.fail(old!, 'PROCESSING_TRANSIENT', false),
    ).rejects.toThrow();
    await expect(execution.assertAcknowledged(old!)).rejects.toThrow();
    expect(
      await db.query('SELECT * FROM videos WHERE id=$1', [payload.videoId]),
    ).toEqual(before);
    expect(
      await db.query('SELECT * FROM video_processing_outbox WHERE id=$1', [
        payload.outboxId,
      ]),
    ).toEqual(intent);
    expect(
      await db.query(
        'SELECT * FROM video_resource_reservations WHERE video_id=$1',
        [payload.videoId],
      ),
    ).toEqual(reservations);
  });

  // Schema/transaction characterization ONLY. These are deliberately NOT
  // finalizer tests. Existing schema is sufficient; dedicated finalizer tests
  // now exercise the actual payload/fence/attempt transaction separately.
  it.each([
    'extra-field',
    'unreduced-rational',
    'non-normalized',
    'missing-playback',
  ] as const)(
    'should roll back a provisional outbox ACK when existing metadata constraints reject %s',
    async (reason) => {
      await execution.claim(payload);
      const playback = validMediaMetadata();
      const metadata = {
        original: validMediaMetadata(),
        playback: reason === 'missing-playback' ? null : playback,
        ...(reason === 'extra-field' ? { rawProbe: 'forbidden' } : {}),
      };
      if (reason === 'unreduced-rational')
        playback.frameRate = { numerator: 60, denominator: 2 };
      if (reason === 'non-normalized') playback.pixelFormat = 'yuv444p';
      const before = await db.query<unknown>(
        'SELECT * FROM videos WHERE id=$1',
        [payload.videoId],
      );
      const intent = await db.query<unknown>(
        'SELECT * FROM video_processing_outbox WHERE id=$1',
        [payload.outboxId],
      );
      await expect(
        db.transaction(async (manager) => {
          await manager.query(
            'UPDATE video_processing_outbox SET terminal_at=clock_timestamp() WHERE id=$1',
            [payload.outboxId],
          );
          await manager.query(
            `UPDATE videos SET status='ready',playback_key='test-only/playback.mp4',
          thumbnail_key='test-only/thumbnail.jpg',playback_size=19,duration=5,original_sha256=$2,metadata=$3::jsonb WHERE id=$1`,
            [payload.videoId, 'a'.repeat(64), JSON.stringify(metadata)],
          );
        }),
      ).rejects.toMatchObject({ code: '23514' });
      expect(
        await db.query('SELECT * FROM videos WHERE id=$1', [payload.videoId]),
      ).toEqual(before);
      expect(
        await db.query('SELECT * FROM video_processing_outbox WHERE id=$1', [
          payload.outboxId,
        ]),
      ).toEqual(intent);
    },
  );
});
