import { Test, type TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { DataSource, type EntityManager } from 'typeorm';
import { FilesystemCapacityService } from '../processing/filesystem-capacity.service';
import {
  RESOURCE_TARGETS,
  type ResourceTarget,
} from '../processing/resource-admission.types';
import {
  cleanAllTables,
  createTestDataSource,
} from '../test/create-test-data-source';
import { seedSession, seedVideo } from '../test/video-persistence';
import { ResourceReservation } from './entities/resource-reservation.entity';
import {
  ProcessingExecutionStoreService,
  type ExecutionClaim,
} from './processing-execution-store.service';
import {
  ProcessingWriterRegistryService,
  type StageProcessingAttempt,
} from './processing-writer-registry.service';
import { MAX_PROCESSING_BINDING_BYTES } from './processing-binding';

type TransactionWork = (manager: EntityManager) => Promise<unknown>;
type TransactionIsolation = Parameters<DataSource['transaction']>[0];

async function invokeBound(
  method: unknown,
  parameters: unknown[],
): Promise<unknown> {
  if (typeof method !== 'function') throw new Error('Bound method required');
  const result: unknown = Reflect.apply(method, undefined, parameters);
  return await result;
}

// Authored BEFORE implementation, NOT RUN. Requires the future CLI-generated
// migration APPLIED to a guarded disposable DB. Never synchronize/test DDL.
// Explicit opt-in only: test/jest-prototype-processing-registry.cjs.
describe('ProcessingWriterRegistryService (real PostgreSQL source)', () => {
  let db: DataSource;
  let module: TestingModule;
  let registry: ProcessingWriterRegistryService;
  let executions: ProcessingExecutionStoreService;
  let input: StageProcessingAttempt;
  let claim: ExecutionClaim;
  let schemaReady = false;
  const GiB = 1024n ** 3n;
  const scratch: ResourceTarget = {
    name: 'scratch',
    path: '/scratch',
    deviceGroup: 'scratch',
    expectedDevice: '42',
    expectedUid: 1000,
    budget: 'host',
    initialAvailableBytes: 100n * GiB,
    otherGrowthBytes: 1n,
  };
  const storage: ResourceTarget = {
    ...scratch,
    name: 'storage',
    path: '/storage',
    deviceGroup: 'storage',
    expectedDevice: '43',
  };
  const capacity = {
    inspect: jest.fn((target: ResourceTarget) =>
      Promise.resolve({
        device: target.expectedDevice,
        uid: target.expectedUid,
        availableBytes: 90n * GiB,
      }),
    ),
  };

  beforeAll(async () => {
    if (process.env.ALLOW_PROCESSING_REGISTRY_PROTOTYPE !== '1') {
      throw new Error(
        'Processing registry prototype requires ALLOW_PROCESSING_REGISTRY_PROTOTYPE=1',
      );
    }
    db = await createTestDataSource([], { synchronize: false }).initialize();
    // Fail BEFORE any fixture cleanup against the current production schema.
    const [schema] = await db.query<{ present: boolean }[]>(
      `SELECT EXISTS (SELECT 1 FROM information_schema.columns
       WHERE table_schema='public' AND table_name='video_resource_reservations'
         AND column_name='processing_binding') AS present`,
    );
    if (!schema?.present) {
      throw new Error(
        'Processing registry prototype requires future CLI-generated/reviewed/applied processing_binding migration; current lean schema is unsupported (no synchronize or test DDL)',
      );
    }
    schemaReady = true;
    module = await Test.createTestingModule({
      providers: [
        ProcessingWriterRegistryService,
        ProcessingExecutionStoreService,
        { provide: DataSource, useValue: db },
        { provide: RESOURCE_TARGETS, useValue: [scratch, storage] },
        { provide: FilesystemCapacityService, useValue: capacity },
      ],
    }).compile();
    registry = module.get(ProcessingWriterRegistryService);
    executions = module.get(ProcessingExecutionStoreService);
  });
  beforeEach(async () => {
    await cleanAllTables(db);
    const { videoId } = await seedVideo(db, '3');
    const sessionId = await seedSession(db, videoId, '3');
    await db.query(
      `UPDATE video_upload_sessions SET status='completed',
      manifest='[{"partNumber":1,"etag":"fixture-part"}]'::jsonb WHERE id=$1`,
      [sessionId],
    );
    await db.query("UPDATE videos SET status='processing' WHERE id=$1", [
      videoId,
    ]);
    const payload = {
      version: 1 as const,
      videoId,
      outboxId: randomUUID(),
      generation: 1,
      originalKey: `original/${videoId}`,
    };
    await db.query(
      'INSERT INTO video_processing_outbox(id,video_id,generation,payload) VALUES($1,$2,1,$3::jsonb)',
      [payload.outboxId, videoId, JSON.stringify(payload)],
    );
    input = {
      payload,
      attemptId: randomUUID(),
      workspace: { root: '/scratch', uid: 1000, device: '42' },
      source: {
        bucket: 'private',
        key: payload.originalKey,
        etag: '"head"',
        bytes: '3',
        metadata: {
          'video-id': videoId,
          'session-id': sessionId,
          generation: '1',
          'declared-size': '3',
        },
      },
      projection: {
        inputBytes: 3n,
        outputEnvelopeBytes: 20n,
        jpegCeilingBytes: 5n,
        fixture: null,
        scratch,
        storage,
        allocation: {
          fixture: { blockBytes: 4096n, metadataBytes: 4096n },
          scratch: { blockBytes: 4096n, metadataBytes: 4096n },
          storage: { blockBytes: 4096n, metadataBytes: 4096n },
          multipartPartBytes: 67108864n,
        },
      },
    };
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    if (schemaReady) await cleanAllTables(db);
  });
  afterAll(async () => {
    await module?.close();
    if (db?.isInitialized) await db.destroy();
  });

  async function staged() {
    const handle = await registry.stage(input);
    claim = (await executions.claim(input.payload))!;
    return await registry.bindExecution(handle, claim);
  }
  async function ledger() {
    return await db.query<
      {
        id: string;
        projected_bytes: string;
        materialized_bytes: string;
        writer_state: string;
        fence: string;
      }[]
    >(
      'SELECT id,projected_bytes,materialized_bytes,writer_state,fence FROM video_resource_reservations ORDER BY id',
    );
  }

  it('should stage before execution without consuming an attempt and keep private binding out of default selects', async () => {
    const handle = await registry.stage(input);
    const [outbox] = await db.query<{ execution_attempts: number }[]>(
      'SELECT execution_attempts FROM video_processing_outbox',
    );
    expect(outbox.execution_attempts).toBe(0);
    expect(
      (
        await db
          .getRepository(ResourceReservation)
          .findOneByOrFail({ id: handle.anchorId })
      ).processing_binding,
    ).toBeUndefined();
    expect((await registry.inspect(handle)).execution).toBeNull();
    expect(
      (await ledger()).every((row) => row.writer_state === 'unresolved'),
    ).toBe(true);
  });

  it('should persist the pre-claim source and bind its completed staging attempt to the later exact claim', async () => {
    let handle = await registry.stage(input);
    handle = await registry.register(handle, {
      role: 'source',
      path: `/scratch/${input.attemptId}/input.media`,
      key: input.source.key,
      cap: '3',
      expectedBytes: '3',
      identity: null,
    });
    await expect(
      registry.bindExecution(handle, {
        payload: input.payload,
        fence: '1',
        attempt: 1,
      }),
    ).rejects.toThrow();
    handle = await registry.record(handle, 'source', {
      bytes: '3',
      localClosed: true,
      transportClosed: true,
      complete: true,
      remoteUncertain: false,
      abortAcknowledged: false,
    });
    claim = (await executions.claim(input.payload))!;
    handle = await registry.bindExecution(handle, claim);
    expect((await registry.inspect(handle)).execution).toEqual(claim);
    // This does NOT mint/rebind the primitive's exact WeakMap source receipt.
    expect(
      (await registry.inspect(handle)).writers[0].observation?.complete,
    ).toBe(true);
  });

  it('should keep a committed uncertain writer and full ledger after a lost registration ACK', async () => {
    const handle = await staged();
    const original: unknown = db.transaction.bind(db);
    jest.spyOn(db, 'transaction').mockImplementationOnce(async (callback) => {
      await invokeBound(original, [callback]);
      throw new Error('lost registration ACK');
    });
    await expect(
      registry.register(handle, {
        role: 'source',
        path: `/scratch/${input.attemptId}/input.media`,
        key: input.source.key,
        cap: '3',
        expectedBytes: '3',
        identity: null,
      }),
    ).rejects.toThrow('lost registration ACK');
    const [row] = await db.query<
      { processing_binding: { writers: { phase: string }[] } }[]
    >(
      'SELECT processing_binding FROM video_resource_reservations WHERE id=$1',
      [handle.anchorId],
    );
    expect(row.processing_binding.writers[0].phase).toBe('uncertain');
    expect(
      (await ledger()).every(
        (reservation) =>
          reservation.writer_state === 'unresolved' &&
          BigInt(reservation.projected_bytes) > 0n,
      ),
    ).toBe(true);
    await expect(registry.check(handle)).rejects.toThrow();
  });

  it('should register source before I/O, bind UploadId before parts, persist explicit uncertainty, retaining full allocations', async () => {
    let handle = await staged();
    const before = await ledger();
    handle = await registry.register(handle, {
      role: 'source',
      path: `/scratch/${input.attemptId}/input.media`,
      key: input.source.key,
      cap: '3',
      expectedBytes: '3',
      identity: null,
    });
    const document = await registry.inspect(handle);
    expect(document.writers[0]).toMatchObject({
      phase: 'uncertain',
      uploadId: null,
      observation: null,
    });
    handle = await registry.record(handle, 'source', {
      bytes: '3',
      localClosed: true,
      transportClosed: true,
      complete: true,
      remoteUncertain: false,
      abortAcknowledged: false,
    });
    handle = await registry.register(handle, {
      role: 'remote-playback',
      path: `/scratch/${input.attemptId}/playback.mp4`,
      key: `processed/${claim.payload.videoId}/g1/f${claim.fence}/${input.attemptId}/${randomUUID()}/playback.mp4`,
      cap: '20',
      expectedBytes: '19',
      identity: { dev: '42', ino: '2', mtimeNs: '3', ctimeNs: '4' },
    });
    await expect(
      registry.check(handle, 'remote-playback', true),
    ).rejects.toThrow();
    handle = await registry.bindUpload(
      handle,
      'remote-playback',
      'opaque-upload',
    );
    await expect(
      registry.check(handle, 'remote-playback', true),
    ).resolves.toBeUndefined();
    handle = await registry.record(handle, 'remote-playback', {
      bytes: '19',
      localClosed: true,
      transportClosed: false,
      complete: false,
      remoteUncertain: true,
      abortAcknowledged: false,
    });
    expect((await registry.inspect(handle)).writers.at(-1)?.phase).toBe(
      'uncertain',
    );
    const after = await ledger();
    const withoutFence = (row: Awaited<ReturnType<typeof ledger>>[number]) =>
      Object.fromEntries(
        Object.entries(row).filter(([key]) => key !== 'fence'),
      );
    expect(after.map(withoutFence)).toEqual(before.map(withoutFence));
  });

  it.each([
    'generation',
    'fence',
    'attempt',
    'payload',
    'lease',
    'reservation',
  ] as const)(
    'should reject current-check mismatch %s without releasing anything',
    async (reason) => {
      const handle = await staged();
      if (reason === 'generation')
        await db.query('UPDATE videos SET generation=2 WHERE id=$1', [
          input.payload.videoId,
        ]);
      if (reason === 'fence')
        await db.query(
          'UPDATE videos SET processing_fence=processing_fence+1 WHERE id=$1',
          [input.payload.videoId],
        );
      if (reason === 'attempt')
        await db.query(
          'UPDATE video_processing_outbox SET execution_attempts=2',
        );
      if (reason === 'payload')
        await db.query(
          "UPDATE video_processing_outbox SET payload=jsonb_set(payload,'{originalKey}','\"other\"')",
        );
      if (reason === 'lease')
        await db.query(
          "UPDATE videos SET lease_until=clock_timestamp()-interval '1 second'",
        );
      if (reason === 'reservation')
        await db.query(
          'UPDATE video_resource_reservations SET fence=fence+1 WHERE id=$1',
          [handle.anchorId],
        );
      const before = await ledger();
      await expect(registry.check(handle)).rejects.toThrow();
      expect(await ledger()).toEqual(before);
    },
  );

  it('should reject rebind, duplicate stage and stale concurrent mutation fences', async () => {
    const stagedHandle = await registry.stage(input);
    claim = (await executions.claim(input.payload))!;
    const handle = await registry.bindExecution(stagedHandle, claim);
    await expect(
      registry.bindExecution(handle, {
        ...claim,
        fence: (BigInt(claim.fence) + 1n).toString(),
      }),
    ).rejects.toThrow();
    await expect(
      registry.stage({ ...input, attemptId: randomUUID() }),
    ).rejects.toThrow();
    const writer = {
      role: 'source' as const,
      path: `/scratch/${input.attemptId}/input.media`,
      key: input.source.key,
      cap: '3',
      expectedBytes: '3',
      identity: null,
    };
    const results = await Promise.allSettled([
      registry.register(handle, writer),
      registry.register(handle, writer),
    ]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    expect(
      results.filter((result) => result.status === 'rejected'),
    ).toHaveLength(1);
    await expect(registry.check(stagedHandle)).rejects.toThrow();
  });

  it('should not allocate when remeasurement fails or payload/source mismatches', async () => {
    capacity.inspect.mockRejectedValueOnce(new Error('unavailable'));
    await expect(registry.stage(input)).rejects.toThrow();
    expect(await ledger()).toEqual([]);
    await expect(
      registry.stage({ ...input, source: { ...input.source, key: 'other' } }),
    ).rejects.toThrow();
    expect(await ledger()).toEqual([]);
  });

  it('should renew only live exact claims, advance all reservation fences and keep full allocations', async () => {
    const handle = await staged();
    const before = await ledger();
    const renewed = await registry.heartbeat(handle);
    await expect(registry.check(handle)).rejects.toThrow();
    await expect(registry.check(renewed)).resolves.toBeUndefined();
    const after = await ledger();
    expect(after.map((row) => row.projected_bytes)).toEqual(
      before.map((row) => row.projected_bytes),
    );
    expect(
      after.every(
        (row, index) => BigInt(row.fence) > BigInt(before[index].fence),
      ),
    ).toBe(true);
    await db.query(
      "UPDATE video_resource_reservations SET lease_until=clock_timestamp()-interval '1 second'",
    );
    await expect(registry.heartbeat(renewed)).rejects.toThrow();
    expect(
      (await ledger()).every((row) => row.writer_state === 'unresolved'),
    ).toBe(true);
  });

  it('should retain both partial JPEG allocations but allow only one remote JPEG selection and no rebinding UploadId', async () => {
    let handle = await staged();
    const before = await ledger();
    const remote = (
      role: 'remote-thumbnail' | 'remote-thumbnail-fallback',
    ) => ({
      role,
      path: `/scratch/${input.attemptId}/${role === 'remote-thumbnail' ? 'thumbnail.jpg' : 'thumbnail-fallback.jpg'}`,
      key: `processed/${claim.payload.videoId}/g1/f${claim.fence}/${input.attemptId}/${randomUUID()}/${role === 'remote-thumbnail' ? 'thumbnail.jpg' : 'thumbnail-fallback.jpg'}`,
      cap: '5',
      expectedBytes: '4',
      identity: { dev: '42', ino: '2', mtimeNs: '3', ctimeNs: '4' },
    });
    handle = await registry.register(handle, remote('remote-thumbnail'));
    handle = await registry.bindUpload(
      handle,
      'remote-thumbnail',
      'first-upload',
    );
    await expect(
      registry.bindUpload(handle, 'remote-thumbnail', 'replacement'),
    ).rejects.toThrow();
    handle = await registry.record(handle, 'remote-thumbnail', {
      bytes: '4',
      localClosed: true,
      transportClosed: true,
      complete: true,
      remoteUncertain: false,
      abortAcknowledged: false,
    });
    await expect(
      registry.register(handle, remote('remote-thumbnail-fallback')),
    ).rejects.toThrow();
    expect((await ledger()).map((row) => row.projected_bytes)).toEqual(
      before.map((row) => row.projected_bytes),
    );
  });

  it('should roll back registration when a lease expires after the reservation lock', async () => {
    const handle = await staged();
    const original: unknown = db.transaction.bind(db);
    jest
      .spyOn(db, 'transaction')
      .mockImplementation(
        async (
          first: TransactionIsolation | TransactionWork,
          second?: TransactionWork,
        ): Promise<unknown> => {
          const callback = typeof first === 'function' ? first : second;
          if (!callback) throw new Error('Transaction callback required');
          const work: TransactionWork = async (manager) => {
            const query: unknown = manager.query.bind(manager);
            jest
              .spyOn(manager, 'query')
              .mockImplementation(
                async (sql: string, parameters?: unknown[]) => {
                  const result = await invokeBound(query, [sql, parameters]);
                  if (
                    sql.includes('FROM video_resource_reservations') &&
                    sql.includes('FOR UPDATE')
                  ) {
                    await invokeBound(query, [
                      "UPDATE videos SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",
                      [input.payload.videoId],
                    ]);
                  }
                  return result;
                },
              );
            return await callback(manager);
          };
          const result: unknown = await (typeof first === 'function'
            ? invokeBound(original, [work])
            : invokeBound(original, [first, work]));
          return result;
        },
      );
    const before = await ledger();
    await expect(
      registry.register(handle, {
        role: 'source',
        path: `/scratch/${input.attemptId}/input.media`,
        key: input.source.key,
        cap: '3',
        expectedBytes: '3',
        identity: null,
      }),
    ).rejects.toThrow();
    expect(await ledger()).toEqual(before);
  });

  it('should enforce DB MAXJSON/version/object constraints, not just application validation', async () => {
    const handle = await registry.stage(input);
    for (const invalid of [
      [],
      { version: 2 },
      { version: 1, padding: 'x'.repeat(MAX_PROCESSING_BINDING_BYTES) },
    ]) {
      await expect(
        db.query(
          'UPDATE video_resource_reservations SET processing_binding=$2::jsonb WHERE id=$1',
          [handle.anchorId, JSON.stringify(invalid)],
        ),
      ).rejects.toThrow();
    }
  });
});
