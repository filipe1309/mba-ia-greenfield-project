import { Test, type TestingModule } from '@nestjs/testing';
import { Global, Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { mkdtemp, rm, stat, statfs, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createTestDataSource,
  cleanAllTables,
} from '../test/create-test-data-source';
import { seedVideo, seedSession } from '../test/video-persistence';
import { ResourceAdmissionModule } from './resource-admission.module';
import { ResourceAdmissionService } from './resource-admission.service';
import { FilesystemCapacityService } from './filesystem-capacity.service';
import {
  RESOURCE_TARGETS,
  type ResourceTarget,
  type ReservationClaim,
  type QuiescenceProof,
} from './resource-admission.types';

@Global()
@Module({
  providers: [{ provide: DataSource, useValue: {} }],
  exports: [DataSource],
})
class TestDatabaseModule {}

describe('ResourceAdmissionService (integration)', () => {
  let module: TestingModule;
  let db: DataSource;
  let service: ResourceAdmissionService;
  let directory: string;
  let targets: ResourceTarget[];
  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'si0331-admission-'));
    const filesystem = await statfs(directory, { bigint: true });
    const identity = await stat(directory, { bigint: true });
    targets = ['storage', 'fixtures'].map((name) => ({
      name,
      path: directory,
      deviceGroup: 'si0331-owned-vm',
      expectedDevice: identity.dev.toString(),
      expectedUid: 1000,
      budget: 'vm' as const,
      initialAvailableBytes: filesystem.bavail * filesystem.bsize,
      otherGrowthBytes: 1024n ** 3n,
    }));
    db = await createTestDataSource([], { synchronize: false }).initialize();
    module = await Test.createTestingModule({
      imports: [TestDatabaseModule, ResourceAdmissionModule.register(targets)],
    })
      .overrideProvider(DataSource)
      .useValue(db)
      .compile();
    service = module.get(ResourceAdmissionService);
  });
  beforeEach(async () => {
    await cleanAllTables(db);
  });
  afterAll(async () => {
    if (db?.isInitialized) {
      await cleanAllTables(db);
      await db.destroy();
    }
    await module?.close();
    if (directory) await rm(directory, { recursive: true, force: true });
  });

  it('admits a fixture before video/session existence without writing media', async () => {
    const claim = await service.reserveFixture('fixtures', 64n);
    const [row] = await db.query<Record<string, unknown>[]>(
      'SELECT * FROM video_resource_reservations WHERE id=$1',
      [claim.id],
    );
    expect(row).toMatchObject({
      video_id: null,
      upload_session_id: null,
      projected_bytes: '64',
      materialized_bytes: '0',
    });
    expect(await readdir(directory)).toEqual([]);
  });

  it('reserves exactly 2I+2MiB before any future multipart create/sign and preserves initiating IDs', async () => {
    const { videoId } = await seedVideo(db, '32');
    const sessionId = await seedSession(db, videoId, '32');
    const claim = await service.reserveUpload('storage', {
      videoId,
      sessionId,
      generation: 1,
    });
    const [row] = await db.query<Record<string, unknown>[]>(
      'SELECT * FROM video_resource_reservations WHERE id=$1',
      [claim.id],
    );
    expect(row).toMatchObject({
      video_id: videoId,
      upload_session_id: sessionId,
      projected_bytes: '2097216',
    });
    const [session] = await db.query<
      { status: string; upload_id: string | null }[]
    >('SELECT status,upload_id FROM video_upload_sessions WHERE id=$1', [
      sessionId,
    ]);
    expect(session).toEqual({ status: 'initiating', upload_id: null });
    expect(
      await service.reserveUpload('storage', {
        videoId,
        sessionId,
        generation: 1,
      }),
    ).toEqual(claim);
  });

  async function withBudget(
    remaining: bigint,
    work: (admission: ResourceAdmissionService) => Promise<void>,
  ) {
    const measured = await statfs(directory, { bigint: true });
    const f = measured.bavail * measured.bsize;
    const fractional = (targets[0].initialAvailableBytes + 9n) / 10n;
    const h = fractional > 1024n ** 3n ? fractional : 1024n ** 3n;
    const budgetTargets = targets.map((target) => ({
      ...target,
      otherGrowthBytes: f - h - remaining,
    }));
    const testModule = await Test.createTestingModule({
      providers: [
        ResourceAdmissionService,
        FilesystemCapacityService,
        { provide: DataSource, useValue: db },
        { provide: RESOURCE_TARGETS, useValue: budgetTargets },
      ],
    }).compile();
    try {
      await work(testModule.get(ResourceAdmissionService));
    } finally {
      await testModule.close();
    }
  }

  it('serializes concurrent uploads sharing real filesystem F/H, not one margin per mount', async () => {
    const a = await seedVideo(db, '32');
    const b = await seedVideo(db, '32');
    const first = {
      videoId: a.videoId,
      sessionId: await seedSession(db, a.videoId, '32'),
      generation: 1,
    };
    const second = {
      videoId: b.videoId,
      sessionId: await seedSession(db, b.videoId, '32'),
      generation: 1,
    };
    await withBudget(3n * 1024n ** 2n, async (admission) => {
      const results = await Promise.allSettled([
        admission.reserveUpload('storage', first),
        admission.reserveUpload('fixtures', second),
      ]);
      expect(
        results.filter((result) => result.status === 'fulfilled'),
      ).toHaveLength(1);
      expect(
        results.filter((result) => result.status === 'rejected'),
      ).toHaveLength(1);
      const [ledger] = await db.query<{ count: string; bytes: string }[]>(
        'SELECT count(*)::text AS count,SUM(projected_bytes)::text AS bytes FROM video_resource_reservations',
      );
      expect(ledger).toEqual({ count: '1', bytes: '2097216' });
    });
  });

  it('keeps initiating resource IDs on capacity denial and admits on restored capacity without signing', async () => {
    const { videoId } = await seedVideo(db, '32');
    const sessionId = await seedSession(db, videoId, '32');
    const binding = { videoId, sessionId, generation: 1 };
    await withBudget(1024n, async (admission) => {
      await expect(
        admission.reserveUpload('storage', binding),
      ).rejects.toMatchObject({
        errorCode: 'STORAGE_UNAVAILABLE',
        httpStatus: 503,
      });
    });
    const [row] = await db.query<Record<string, unknown>[]>(
      'SELECT v.id AS video_id,v.status AS video_status,s.id AS session_id,s.status,s.upload_id FROM videos v JOIN video_upload_sessions s ON s.video_id=v.id WHERE v.id=$1',
      [videoId],
    );
    expect(row).toEqual({
      video_id: videoId,
      session_id: sessionId,
      video_status: 'draft',
      status: 'initiating',
      upload_id: null,
    });
    await expect(
      service.reserveUpload('storage', binding),
    ).resolves.toHaveProperty('id');
  });

  async function upload() {
    const { videoId } = await seedVideo(db, '32');
    const sessionId = await seedSession(db, videoId, '32');
    const binding = { videoId, sessionId, generation: 1 };
    return { binding, claim: await service.reserveUpload('storage', binding) };
  }

  async function proof(claim: ReservationClaim): Promise<QuiescenceProof> {
    const [clock] = await db.query<{ now: Date }[]>(
      'SELECT clock_timestamp() AS now',
    );
    return {
      reservation: { ...claim },
      observedAt: clock.now,
      localWriterClosed: true,
      externalWritesStopped: true,
      abortConfirmed: true,
      partsAbsent: true,
      filesReconciled: true,
      materializedBytes: 0n,
    };
  }

  it('refuses a signed PUT in initiating, before future upload business changes state', async () => {
    const { claim } = await upload();
    await expect(
      service.markExternalWriter(claim, new Date(Date.now() + 60000)),
    ).rejects.toMatchObject({ errorCode: 'RESOURCE_RESERVATION_CONFLICT' });
  });

  it('records maximum PUT expiry before exposure, fences stale claims and does not shorten expiry', async () => {
    const { claim, binding } = await upload();
    await db.query(
      "UPDATE video_upload_sessions SET status='uploading',upload_id='test-only' WHERE id=$1",
      [binding.sessionId],
    );
    const expires = new Date(Date.now() + 120000);
    const next = await service.markExternalWriter(claim, expires);
    await expect(service.heartbeat(claim)).rejects.toMatchObject({
      errorCode: 'RESOURCE_RESERVATION_CONFLICT',
    });
    const final = await service.markExternalWriter(
      next,
      new Date(Date.now() + 60000),
    );
    const [row] = await db.query<
      { writer_state: string; last_signed_put_expires_at: Date }[]
    >(
      'SELECT writer_state,last_signed_put_expires_at FROM video_resource_reservations WHERE id=$1',
      [claim.id],
    );
    expect(row).toEqual({
      writer_state: 'unresolved',
      last_signed_put_expires_at: expires,
    });
    await expect(
      service.release(final, await proof(final)),
    ).rejects.toMatchObject({
      errorCode: 'RESOURCE_RESERVATION_CONFLICT',
    });
  });

  it('counts expired leases and expired sessions until external quiescence and files are proven', async () => {
    const { claim, binding } = await upload();
    await service.markExternalWriter(claim);
    const [[stored]] = await db.query<[{ fence: string }[], number]>(
      "UPDATE video_resource_reservations SET lease_until=now()-interval '1 minute' WHERE id=$1 RETURNING fence",
      [claim.id],
    );
    const current = { ...claim, fence: stored.fence };
    await db.query(
      "UPDATE video_upload_sessions SET status='expired' WHERE id=$1",
      [binding.sessionId],
    );
    await withBudget(3n * 1024n ** 2n, async (admission) => {
      await expect(
        admission.reserveFixture('fixtures', 2n * 1024n ** 2n),
      ).rejects.toMatchObject({ errorCode: 'STORAGE_UNAVAILABLE' });
    });
    const evidence = await proof(current);
    for (const field of [
      'localWriterClosed',
      'externalWritesStopped',
      'abortConfirmed',
      'partsAbsent',
      'filesReconciled',
    ] as const) {
      await expect(
        service.release(current, { ...evidence, [field]: false }),
      ).rejects.toMatchObject({ errorCode: 'RESOURCE_RESERVATION_CONFLICT' });
    }
    await expect(service.heartbeat(current)).rejects.toMatchObject({
      errorCode: 'RESOURCE_RESERVATION_CONFLICT',
    });
    await expect(service.release(current, evidence)).resolves.toHaveProperty(
      'fence',
    );
    const [row] = await db.query<{ writer_state: string }[]>(
      'SELECT writer_state FROM video_resource_reservations WHERE id=$1',
      [claim.id],
    );
    expect(row.writer_state).toBe('released');
  });

  it('does not subtract already materialized bytes twice and retains all non-released writer states', async () => {
    const claim = await service.reserveFixture('fixtures', 2n * 1024n ** 2n);
    const measured = await service.reconcileMaterialized(
      claim,
      2n * 1024n ** 2n,
    );
    await withBudget(1024n ** 2n, async (admission) => {
      await expect(
        admission.reserveFixture('fixtures', 64n),
      ).resolves.toHaveProperty('id');
    });
    await expect(
      service.reconcileMaterialized(measured, 0n),
    ).rejects.toMatchObject({ errorCode: 'RESOURCE_RESERVATION_CONFLICT' });
  });

  it('rejects stale proof after a new heartbeat and rolls back stale CAS', async () => {
    const claim = await service.reserveFixture('fixtures', 64n);
    const oldProof = await proof(claim);
    const current = await service.heartbeat(claim);
    await expect(service.release(current, oldProof)).rejects.toMatchObject({
      errorCode: 'RESOURCE_RESERVATION_CONFLICT',
    });
    const results = await Promise.allSettled([
      service.heartbeat(current),
      service.heartbeat(current),
    ]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
  });

  it.each(['heartbeat', 'writer', 'materialized', 'resume'] as const)(
    'rejects same-millisecond proof predating %s even with the current writer claim',
    async (mutation) => {
      const { claim, binding } = await upload();
      const oldProof = await proof(claim);
      // Deterministic PG microsecond ordering collapsed by the JS Date decoder.
      oldProof.observedAt = new Date('2026-01-01T00:00:00.123Z');
      const current =
        mutation === 'heartbeat'
          ? await service.heartbeat(claim)
          : mutation === 'writer'
            ? await service.markExternalWriter(claim)
            : mutation === 'materialized'
              ? await service.reconcileMaterialized(claim, 0n)
              : await service.resumeInitiation('storage', binding);
      await db.query(
        "UPDATE video_resource_reservations SET updated_at='2026-01-01T00:00:00.123900Z' WHERE id=$1",
        [claim.id],
      );
      const [row] = await db.query<{ updated_at: Date }[]>(
        'SELECT updated_at FROM video_resource_reservations WHERE id=$1',
        [claim.id],
      );
      expect(row.updated_at).toEqual(oldProof.observedAt);
      await expect(service.release(current, oldProof)).rejects.toMatchObject({
        errorCode: 'RESOURCE_RESERVATION_CONFLICT',
      });
      // Rejection must retain the live writer claim, not advance its fence.
      await expect(service.heartbeat(current)).resolves.toHaveProperty('fence');
    },
  );

  it('rejects proof from a different reservation at the same fence', async () => {
    const first = await service.reserveFixture('fixtures', 64n);
    const second = await service.reserveFixture('fixtures', 64n);
    const evidence = await proof(first);
    expect(first.fence).toBe(second.fence);
    await expect(service.release(second, evidence)).rejects.toMatchObject({
      errorCode: 'RESOURCE_RESERVATION_CONFLICT',
    });
    await expect(service.heartbeat(second)).resolves.toHaveProperty('fence');
  });

  it('accepts a fresh observation of the unchanged fence even when timestamps share a millisecond', async () => {
    const claim = await service.reserveFixture('fixtures', 64n);
    await db.query(
      "UPDATE video_resource_reservations SET updated_at='2026-01-01T00:00:00.123100Z' WHERE id=$1",
      [claim.id],
    );
    const evidence = await proof(claim);
    evidence.observedAt = new Date('2026-01-01T00:00:00.123Z');
    await expect(service.release(claim, evidence)).resolves.toHaveProperty(
      'fence',
    );
  });

  it('never creates a missing configured path and rejects device/UID mismatch with real statfs', async () => {
    for (const change of [
      { path: join(directory, 'absent') },
      { expectedUid: 1001 },
      { expectedDevice: 'not-this-device' },
    ]) {
      const testModule = await Test.createTestingModule({
        providers: [
          ResourceAdmissionService,
          FilesystemCapacityService,
          { provide: DataSource, useValue: db },
          {
            provide: RESOURCE_TARGETS,
            useValue: [{ ...targets[0], ...change }],
          },
        ],
      }).compile();
      try {
        await expect(
          testModule
            .get(ResourceAdmissionService)
            .reserveFixture('storage', 64n),
        ).rejects.toMatchObject({ errorCode: 'STORAGE_UNAVAILABLE' });
      } finally {
        await testModule.close();
      }
    }
    expect(await readdir(directory)).toEqual([]);
  });

  it('keeps fixture binding optional but rejects upload bindings missing video and enforces RESTRICT', async () => {
    const { binding } = await upload();
    await expect(
      db.query(
        "INSERT INTO video_resource_reservations(upload_session_id,device_group) VALUES($1,'test')",
        [binding.sessionId],
      ),
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      db.query('DELETE FROM video_upload_sessions WHERE id=$1', [
        binding.sessionId,
      ]),
    ).rejects.toMatchObject({ code: '23503' });
  });

  it('does not release an expired PUT when its external writer is still active', async () => {
    const { claim, binding } = await upload();
    await db.query(
      "UPDATE video_upload_sessions SET status='uploading',upload_id='test-only' WHERE id=$1",
      [binding.sessionId],
    );
    const current = await service.markExternalWriter(
      claim,
      new Date(Date.now() + 60000),
    );
    // Reconciler test setup: expired URLs are NOT evidence that a begun PUT closed.
    await db.query(
      "UPDATE video_resource_reservations SET last_signed_put_expires_at=now()-interval '1 minute',lease_until=now()-interval '1 minute' WHERE id=$1",
      [claim.id],
    );
    await expect(
      service.release(current, {
        ...(await proof(current)),
        externalWritesStopped: false,
      }),
    ).rejects.toMatchObject({ errorCode: 'RESOURCE_RESERVATION_CONFLICT' });
    await expect(
      service.release(current, await proof(current)),
    ).resolves.toHaveProperty('fence');
  });

  it('returns one durable reservation for concurrent admissions of the same upload', async () => {
    const { videoId } = await seedVideo(db, '32');
    const binding = {
      videoId,
      sessionId: await seedSession(db, videoId, '32'),
      generation: 1,
    };
    const results = await Promise.all([
      service.reserveUpload('storage', binding),
      service.reserveUpload('fixtures', binding),
    ]);
    expect(results[0]).toEqual(results[1]);
    const [count] = await db.query<{ count: string }[]>(
      'SELECT count(*)::text AS count FROM video_resource_reservations WHERE upload_session_id=$1',
      [binding.sessionId],
    );
    expect(count.count).toBe('1');
  });

  it('rejects mismatched upload bindings without ledger mutation', async () => {
    const { binding } = await upload();
    const other = await seedVideo(db, '32');
    for (const mismatch of [
      { ...binding, videoId: other.videoId },
      { ...binding, generation: 2 },
    ]) {
      await expect(
        service.reserveUpload('storage', mismatch),
      ).rejects.toMatchObject({ errorCode: 'RESOURCE_RESERVATION_CONFLICT' });
    }
    const [count] = await db.query<{ count: string }[]>(
      'SELECT count(*)::text AS count FROM video_resource_reservations',
    );
    expect(count.count).toBe('1');
  });

  it('rejects expired claims before create/sign and keeps the authoritative reservation', async () => {
    const { claim, binding } = await upload();
    await db.query(
      "UPDATE video_resource_reservations SET lease_until=now()-interval '1 minute' WHERE id=$1",
      [claim.id],
    );
    await expect(service.markExternalWriter(claim)).rejects.toMatchObject({
      errorCode: 'RESOURCE_RESERVATION_CONFLICT',
    });
    await expect(
      service.reserveUpload('storage', binding),
    ).rejects.toMatchObject({ errorCode: 'RESOURCE_RESERVATION_CONFLICT' });
    const [row] = await db.query<
      { projected_bytes: string; writer_state: string }[]
    >(
      'SELECT projected_bytes,writer_state FROM video_resource_reservations WHERE id=$1',
      [claim.id],
    );
    expect(row).toEqual({
      projected_bytes: '2097216',
      writer_state: 'reserved',
    });
  });

  it('rejects invalid/oversized PUT TTL and finalized sessions before writer mutation', async () => {
    const { claim, binding } = await upload();
    await db.query(
      "UPDATE video_upload_sessions SET status='uploading',upload_id='test-only' WHERE id=$1",
      [binding.sessionId],
    );
    for (const expiry of [
      new Date(NaN),
      new Date(Date.now() - 1000),
      new Date(Date.now() + 1200000),
    ]) {
      await expect(
        service.markExternalWriter(claim, expiry),
      ).rejects.toMatchObject({ errorCode: 'RESOURCE_RESERVATION_CONFLICT' });
    }
    await db.query(
      "UPDATE video_upload_sessions SET status='aborting' WHERE id=$1",
      [binding.sessionId],
    );
    await expect(
      service.markExternalWriter(claim, new Date(Date.now() + 60000)),
    ).rejects.toMatchObject({ errorCode: 'RESOURCE_RESERVATION_CONFLICT' });
    const [row] = await db.query<
      { fence: string; last_signed_put_expires_at: Date | null }[]
    >(
      'SELECT fence,last_signed_put_expires_at FROM video_resource_reservations WHERE id=$1',
      [claim.id],
    );
    expect(row).toEqual({ fence: '1', last_signed_put_expires_at: null });
  });
});
