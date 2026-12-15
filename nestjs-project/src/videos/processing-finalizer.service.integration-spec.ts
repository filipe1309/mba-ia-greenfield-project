import { Test, type TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { DataSource, type EntityManager } from 'typeorm';
import {
  cleanAllTables,
  createTestDataSource,
} from '../test/create-test-data-source';
import { seedVideo, validMediaMetadata } from '../test/video-persistence';
import { assertMediaQualification } from '../media/media-core';
import { assertCurrentSourceTransferReceipt } from '../storage/worker-source-transfer';
import { assertFinalizationArtifactReceipt } from '../storage/worker-artifact-upload';
import {
  ProcessingExecutionStoreService,
  type ExecutionClaim,
} from './processing-execution-store.service';
import {
  ProcessingFinalizerService,
  type FinalizationInput,
} from './processing-finalizer.service';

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

// REAL PostgreSQL transaction/CAS tests; only cross-domain proof issuers mocked.
// Authentic primitive issuance is tested separately in media/storage unit tests.
// Authored before implementation; NOT RUN. Requires migrated disposable DB.
jest.mock('../media/media-core', () => ({
  assertMediaQualification: jest.fn(),
}));
jest.mock('../storage/worker-source-transfer', () => ({
  assertCurrentSourceTransferReceipt: jest.fn(),
}));
jest.mock('../storage/worker-artifact-upload', () => ({
  assertFinalizationArtifactReceipt: jest.fn(),
}));

describe('ProcessingFinalizerService (real PostgreSQL, offline source)', () => {
  let db: DataSource;
  let module: TestingModule;
  let service: ProcessingFinalizerService;
  let execution: ProcessingExecutionStoreService;
  let input: FinalizationInput;
  let claim: ExecutionClaim;

  function transactionImplementation(
    effect: (
      run: (work: TransactionWork) => Promise<unknown>,
      callback: TransactionWork,
    ) => Promise<unknown>,
  ) {
    const original: unknown = db.transaction.bind(db);
    return async (
      first: TransactionIsolation | TransactionWork,
      second?: TransactionWork,
    ): Promise<unknown> => {
      const callback = typeof first === 'function' ? first : second;
      if (!callback) throw new Error('Transaction callback required');
      const run = async (work: TransactionWork): Promise<unknown> => {
        const result: unknown = await (typeof first === 'function'
          ? invokeBound(original, [work])
          : invokeBound(original, [first, work]));
        return result;
      };
      return await effect(run, callback);
    };
  }

  beforeAll(async () => {
    db = await createTestDataSource([], { synchronize: false }).initialize();
    module = await Test.createTestingModule({
      providers: [
        ProcessingFinalizerService,
        ProcessingExecutionStoreService,
        { provide: DataSource, useValue: db },
      ],
    }).compile();
    service = module.get(ProcessingFinalizerService);
    execution = module.get(ProcessingExecutionStoreService);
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
    claim = (await execution.claim(payload))!;
    const metadata = {
      original: validMediaMetadata(),
      playback: validMediaMetadata(),
    };
    const identity = { dev: 1n, ino: 2n, size: 3n, mtimeNs: 3n, ctimeNs: 4n };
    const source = {
      path: '/scratch/attempt/input.media',
      bytes: 3n,
      sha256: 'a'.repeat(64),
      md5: 'unused',
      identity,
    };
    const evidence = { identity, sha256: source.sha256 };
    const media = {
      metadata,
      playbackPath: '/scratch/attempt/playback.mp4',
      thumbnailPath: '/scratch/attempt/thumbnail.jpg',
      playbackSize: 19n,
      thumbnailSize: 7n,
      source,
      sourceEvidence: evidence,
      playback: { ...evidence, identity: { ...identity, size: 19n } },
      thumbnail: { ...evidence, identity: { ...identity, size: 7n } },
    };
    const playback = {
      key: `processed/${videoId}/playback.mp4`,
      bytes: 19n,
      bucket: 'private',
      attemptId: randomUUID(),
    };
    const thumbnail = {
      key: `processed/${videoId}/thumbnail.jpg`,
      bytes: 7n,
      bucket: 'private',
      attemptId: playback.attemptId,
    };
    input = {
      claim,
      media,
      source,
      playback,
      thumbnail,
      sourcePermit: { register: jest.fn() },
      artifactPermit: { register: jest.fn() },
    };
    jest.mocked(assertMediaQualification).mockReturnValue(media);
    jest.mocked(assertCurrentSourceTransferReceipt).mockResolvedValue({
      receipt: source,
      cwd: '/scratch/attempt',
      sessionId: 'session',
    });
    jest
      .mocked(assertFinalizationArtifactReceipt)
      .mockImplementation((receipt) =>
        Promise.resolve(
          receipt as Awaited<
            ReturnType<typeof assertFinalizationArtifactReceipt>
          >,
        ),
      );
    await db.query(
      "INSERT INTO video_resource_reservations(video_id,device_group,writer_state,projected_bytes) VALUES($1,'offline-finalizer','unresolved',123)",
      [videoId],
    );
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
    await cleanAllTables(db);
  });
  afterAll(async () => {
    await module?.close();
    if (db?.isInitialized) await db.destroy();
  });

  async function snapshot() {
    return {
      video: await db.query<Record<string, unknown>[]>(
        'SELECT * FROM videos WHERE id=$1',
        [claim.payload.videoId],
      ),
      outbox: await db.query<Record<string, unknown>[]>(
        'SELECT * FROM video_processing_outbox WHERE id=$1',
        [claim.payload.outboxId],
      ),
      reservations: await db.query<unknown>(
        'SELECT * FROM video_resource_reservations ORDER BY id',
      ),
    };
  }

  it('should commit exact fields and terminal intent atomically, retaining every reservation; duplicate replay does not write', async () => {
    const before = await snapshot();
    await expect(service.finalize(input)).resolves.toBe('committed');
    const winner = await snapshot();
    expect(winner.video[0]).toMatchObject({
      status: 'ready',
      duration: validMediaMetadata().duration,
      original_sha256: 'a'.repeat(64),
      playback_size: '19',
      failure_code: null,
      lease_until: null,
      playback_key: (input.playback as { key: string }).key,
      thumbnail_key: (input.thumbnail as { key: string }).key,
      metadata: {
        original: validMediaMetadata(),
        playback: validMediaMetadata(),
      },
      processing_fence: claim.fence,
    });
    expect(winner.outbox[0].terminal_at).not.toBeNull();
    expect(winner.reservations).toEqual(before.reservations);
    await expect(service.finalize(input)).resolves.toBe('replayed');
    expect(await snapshot()).toEqual(winner);
  });

  it.each(['generation', 'fence', 'attempt', 'payload', 'lease'] as const)(
    'should reject stale %s without any state/reservation change',
    async (reason) => {
      if (reason === 'generation')
        await db.query('UPDATE videos SET generation=2 WHERE id=$1', [
          claim.payload.videoId,
        ]);
      if (reason === 'fence')
        await db.query(
          'UPDATE videos SET processing_fence=processing_fence+1 WHERE id=$1',
          [claim.payload.videoId],
        );
      if (reason === 'attempt')
        await db.query(
          'UPDATE video_processing_outbox SET execution_attempts=2 WHERE id=$1',
          [claim.payload.outboxId],
        );
      if (reason === 'payload')
        await db.query(
          "UPDATE video_processing_outbox SET payload=jsonb_set(payload,'{originalKey}','\"other\"') WHERE id=$1",
          [claim.payload.outboxId],
        );
      if (reason === 'lease')
        await db.query(
          "UPDATE videos SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",
          [claim.payload.videoId],
        );
      const before = await snapshot();
      await expect(service.finalize(input)).rejects.toThrow();
      expect(await snapshot()).toEqual(before);
    },
  );

  it('should roll back video success if the second (outbox) update fails', async () => {
    const before = await snapshot();
    const implementation = transactionImplementation(async (run, callback) =>
      run(async (manager) => {
        const query: unknown = manager.query.bind(manager);
        jest
          .spyOn(manager, 'query')
          .mockImplementation(async (sql: string, params?: unknown[]) => {
            if (sql.startsWith('UPDATE video_processing_outbox'))
              throw new Error('injected second write failure');
            const result = await invokeBound(query, [sql, params]);
            return result;
          });
        return await callback(manager);
      }),
    );
    jest.spyOn(db, 'transaction').mockImplementation(implementation);
    await expect(service.finalize(input)).rejects.toThrow(
      'injected second write failure',
    );
    expect(await snapshot()).toEqual(before);
  });

  it('should recover a lost commit ACK by exact same-fence candidate reread', async () => {
    const implementation = transactionImplementation(async (run, callback) => {
      await run(callback);
      throw new Error('lost commit ACK');
    });
    jest.spyOn(db, 'transaction').mockImplementationOnce(implementation);
    await expect(service.finalize(input)).resolves.toBe('replayed');
    expect((await snapshot()).video[0].status).toBe('ready');
  });

  it('should serialize simultaneous duplicates to one winner without rewriting it or consuming attempts', async () => {
    const reservations = (await snapshot()).reservations;
    const results = await Promise.all([
      service.finalize(input),
      service.finalize(input),
    ]);
    expect(results.sort()).toEqual(['committed', 'replayed']);
    const winner = await snapshot();
    expect(winner.outbox[0].execution_attempts).toBe(1);
    expect(winner.reservations).toEqual(reservations);
    await service.finalize(input);
    expect(await snapshot()).toEqual(winner);
  });

  it.each(['source', 'playback', 'thumbnail'] as const)(
    'should reject a tampered %s proof before touching DB',
    async (role) => {
      const before = await snapshot();
      if (role === 'source')
        jest
          .mocked(assertCurrentSourceTransferReceipt)
          .mockRejectedValueOnce(new Error('forged source'));
      else
        jest
          .mocked(assertFinalizationArtifactReceipt)
          .mockImplementation((receipt) => {
            if (receipt === input[role])
              return Promise.reject(new Error('forged artifact'));
            return Promise.resolve(
              receipt as Awaited<
                ReturnType<typeof assertFinalizationArtifactReceipt>
              >,
            );
          });
      const transaction = jest.spyOn(db, 'transaction');
      await expect(service.finalize(input)).rejects.toThrow();
      expect(transaction).not.toHaveBeenCalled();
      expect(await snapshot()).toEqual(before);
    },
  );

  it('should snapshot mutable input references and claim before awaiting proof registration', async () => {
    const expected = { ...claim, payload: { ...claim.payload } };
    const mutable = {
      ...input,
      claim: { ...claim, payload: { ...claim.payload } },
    };
    const original = jest
      .mocked(assertCurrentSourceTransferReceipt)
      .getMockImplementation()!;
    jest
      .mocked(assertCurrentSourceTransferReceipt)
      .mockImplementationOnce(async (...args) => {
        mutable.claim.fence = '999';
        mutable.claim.payload.originalKey = 'foreign/key';
        mutable.playback = { key: 'foreign/playback' };
        return await original(...args);
      });
    await expect(service.finalize(mutable)).resolves.toBe('committed');
    expect(
      jest.mocked(assertFinalizationArtifactReceipt).mock.calls[0]?.[2].claim,
    ).toEqual(expected);
    expect((await snapshot()).video[0].playback_key).toBe(
      (input.playback as { key: string }).key,
    );
  });

  it('should reject divergent same-fence replay and old completion after a newer winner', async () => {
    const old = input;
    await db.query(
      "UPDATE videos SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",
      [claim.payload.videoId],
    );
    const next = (await execution.claim(claim.payload))!;
    await service.finalize({ ...input, claim: next });
    const winner = await snapshot();
    await expect(service.finalize(old)).rejects.toThrow();
    await expect(
      service.finalize({
        ...input,
        claim: next,
        playback: { ...(input.playback as object), key: 'other/candidate.mp4' },
      }),
    ).rejects.toThrow();
    expect(await snapshot()).toEqual(winner);
  });

  it('should recheck lease at final UPDATE, not only before a blocked outbox lock', async () => {
    const implementation = transactionImplementation(async (run, callback) =>
      run(async (manager) => {
        const query: unknown = manager.query.bind(manager);
        jest
          .spyOn(manager, 'query')
          .mockImplementation(async (sql: string, params?: unknown[]) => {
            const result = await invokeBound(query, [sql, params]);
            if (
              sql.includes('FROM video_processing_outbox') &&
              sql.includes('FOR UPDATE')
            ) {
              // Deterministic expiry at the lock boundary, without sleeps/timers.
              await invokeBound(query, [
                "UPDATE videos SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",
                [claim.payload.videoId],
              ]);
            }
            return result;
          });
        return await callback(manager);
      }),
    );
    jest.spyOn(db, 'transaction').mockImplementation(implementation);
    const before = await snapshot();
    await expect(service.finalize(input)).rejects.toThrow();
    expect(await snapshot()).toEqual(before);
  });

  it.each(['sha', 'metadata'] as const)(
    'should roll back invalid %s even if a trusted boundary is faulty',
    async (reason) => {
      if (reason === 'sha')
        jest.mocked(assertCurrentSourceTransferReceipt).mockResolvedValue({
          receipt: {
            ...assertMediaQualification(input.media).source,
            sha256: 'not-a-digest',
          },
          cwd: '/scratch/attempt',
          sessionId: 'session',
        });
      else {
        const metadata = {
          original: validMediaMetadata(),
          playback: validMediaMetadata(),
        };
        metadata.playback.frameRate = { numerator: 60, denominator: 2 };
        jest.mocked(assertMediaQualification).mockReturnValue({
          ...assertMediaQualification(input.media),
          metadata,
        });
      }
      const before = await snapshot();
      await expect(service.finalize(input)).rejects.toThrow();
      expect(await snapshot()).toEqual(before);
    },
  );

  it('should refuse an original receipt for a different declared byte count', async () => {
    jest.mocked(assertCurrentSourceTransferReceipt).mockResolvedValue({
      receipt: {
        ...assertMediaQualification(input.media).source,
        bytes: 4n,
      },
      cwd: '/scratch/attempt',
      sessionId: 'session',
    });
    const before = await snapshot();
    await expect(service.finalize(input)).rejects.toThrow();
    expect(await snapshot()).toEqual(before);
  });

  it('should preserve the outcome as uncertain when both commit ACK and reconciliation read fail', async () => {
    const implementation = transactionImplementation(async (run, callback) => {
      await run(callback);
      throw new Error('lost commit ACK');
    });
    jest
      .spyOn(db, 'transaction')
      .mockImplementationOnce(implementation)
      .mockRejectedValueOnce(new Error('read unavailable'));
    const reservations = (await snapshot()).reservations;
    await expect(service.finalize(input)).rejects.toThrow('lost commit ACK');
    const winner = await snapshot();
    expect(winner.video[0].status).toBe('ready');
    expect(winner.reservations).toEqual(reservations);
  });
});
