import { Test, type TestingModule } from '@nestjs/testing';
import { UploadCompletionReconcilerService } from './upload-completion-reconciler.service';
import { UploadCompletionStoreService } from './upload-completion-store.service';
import {
  StorageService,
  StorageObjectNotFoundException,
  StorageOperationException,
} from '../storage/storage.service';
import { UploadStateConflictException } from './videos.errors';
import { PHASE03_DEFAULTS as defaults } from '../config/phase03.constants';

// Tests authored before implementation; NOT RUN under offline authorization.
describe('UploadCompletionReconcilerService', () => {
  let module: TestingModule;
  let service: UploadCompletionReconcilerService;
  const snapshot = {
    videoId: 'video',
    sessionId: 'session',
    generation: 1,
    originalKey: 'original/video',
    expectedSize: '3',
    partSize: 67108864,
    partCount: 1,
    expiresAt: new Date(0),
    status: 'completing' as const,
    videoStatus: 'draft' as const,
  };
  const claim = {
    snapshot,
    token: 'token',
    parts: [{ partNumber: 1, etag: 'opaque-part' }],
  };
  const head = {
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
  const store = {
    claimNextReconciliation: jest.fn<
      ReturnType<UploadCompletionStoreService['claimNextReconciliation']>,
      Parameters<UploadCompletionStoreService['claimNextReconciliation']>
    >(),
    heartbeat: jest.fn(),
    finish: jest.fn(),
    defer: jest.fn(),
  };
  const storage = {
    headObject: jest.fn(),
    completeMultipart: jest.fn(),
    abortMultipart: jest.fn(),
    deleteObject: jest.fn(),
    listParts: jest.fn(),
  };
  beforeEach(async () => {
    jest.resetAllMocks();
    store.claimNextReconciliation
      .mockResolvedValueOnce(claim)
      .mockResolvedValue(null);
    storage.headObject.mockResolvedValue(head);
    module = await Test.createTestingModule({
      providers: [
        UploadCompletionReconcilerService,
        { provide: UploadCompletionStoreService, useValue: store },
        { provide: StorageService, useValue: storage },
      ],
    }).compile();
    service = module.get(UploadCompletionReconcilerService);
  });
  afterEach(async () => {
    await module.close();
    jest.useRealTimers();
    expect(storage.completeMultipart).not.toHaveBeenCalled();
    expect(storage.abortMultipart).not.toHaveBeenCalled();
    expect(storage.deleteObject).not.toHaveBeenCalled();
    expect(storage.listParts).not.toHaveBeenCalled();
  });
  it.each(['known remotely completed intent', 'lost ACK after remote success'])(
    'should recover %s through existing fenced finish only',
    async () => {
      expect(await service.cycle()).toMatchObject({
        completed: 1,
        retained: 0,
      });
      expect(store.finish).toHaveBeenCalledWith(snapshot, claim.token);
      expect(store.defer).not.toHaveBeenCalled();
      // Part ETag is opaque, not the multipart object ETag or a whole-file hash.
      expect(head.etag).not.toBe(claim.parts[0].etag);
    },
  );
  it('should retain the frozen intent/reservation on missing HEAD, with only logical claim deferral', async () => {
    storage.headObject.mockRejectedValue(new StorageObjectNotFoundException());
    expect(await service.cycle()).toMatchObject({ completed: 0, retained: 1 });
    expect(store.finish).not.toHaveBeenCalled();
    expect(store.defer).toHaveBeenCalledWith(snapshot, claim.token);
  });
  it.each([
    { key: 'foreign' },
    { size: 4 },
    { etag: '' },
    ...['video-id', 'session-id', 'generation', 'declared-size'].map((key) => ({
      metadata: { ...head.metadata, [key]: 'foreign' },
    })),
  ])(
    'should retain mismatched identity/size/metadata/ETag %#',
    async (changed) => {
      storage.headObject.mockResolvedValue({ ...head, ...changed });
      expect(await service.cycle()).toMatchObject({ retained: 1 });
      expect(store.finish).not.toHaveBeenCalled();
    },
  );
  it('should not adopt an invalid frozen manifest', async () => {
    store.claimNextReconciliation
      .mockReset()
      .mockResolvedValueOnce({
        ...claim,
        parts: [{ partNumber: 2, etag: 'part' }],
      })
      .mockResolvedValue(null);
    expect(await service.cycle()).toMatchObject({ retained: 1 });
    expect(storage.headObject).not.toHaveBeenCalled();
    expect(store.finish).not.toHaveBeenCalled();
  });
  it('should report stale fencing without counting success or altering another owner', async () => {
    store.finish.mockRejectedValue(new UploadStateConflictException());
    expect(await service.cycle()).toMatchObject({ completed: 0, stale: 1 });
    expect(store.defer).not.toHaveBeenCalled();
  });
  it('should not finish again when the next cycle has no eligible intent', async () => {
    await service.cycle();
    await service.cycle();
    expect(store.finish).toHaveBeenCalledTimes(1);
  });
  it('should inspect at most ten distinct claims per cycle without hot-looping retained intents', async () => {
    store.claimNextReconciliation
      .mockReset()
      .mockImplementation((seen: string[]) =>
        Promise.resolve({
          ...claim,
          snapshot: { ...snapshot, sessionId: `s${seen.length}` },
        }),
      );
    storage.headObject.mockRejectedValue(new StorageObjectNotFoundException());
    expect(await service.cycle()).toMatchObject({ examined: 10, retained: 10 });
    expect(store.claimNextReconciliation).toHaveBeenCalledTimes(10);
    expect(store.claimNextReconciliation.mock.calls[9][0]).toHaveLength(9);
  });
  it('should prevent overlapping cycles while a HEAD is pending', async () => {
    let resolve!: (value: typeof head) => void;
    storage.headObject.mockImplementation(
      () =>
        new Promise<typeof head>((done) => {
          resolve = done;
        }),
    );
    const pending = service.cycle();
    for (let i = 0; i < 10 && !resolve; i++) await Promise.resolve();
    await expect(service.cycle()).rejects.toThrow(
      'Completion reconciliation cycle already running',
    );
    resolve(head);
    await pending;
  });
  it('should join a concurrent failed heartbeat before finish and retain intent after loss of claim', async () => {
    jest.useFakeTimers();
    let resolveHead!: (value: typeof head) => void;
    let rejectRenew!: (error: Error) => void;
    storage.headObject.mockImplementation(
      () =>
        new Promise<typeof head>((done) => {
          resolveHead = done;
        }),
    );
    store.heartbeat.mockImplementation(
      () =>
        new Promise<void>((_done, reject) => {
          rejectRenew = reject;
        }),
    );
    const pending = service.cycle();
    await jest.advanceTimersByTimeAsync(defaults.heartbeatSeconds * 1000);
    resolveHead(head);
    await Promise.resolve();
    expect(store.finish).not.toHaveBeenCalled();
    rejectRenew(new UploadStateConflictException());
    expect(await pending).toMatchObject({ stale: 1, completed: 0 });
    expect(store.defer).not.toHaveBeenCalled();
  });
  it('should retain storage unavailability without exposing transport details', async () => {
    storage.headObject.mockRejectedValue(new StorageOperationException());
    expect(await service.cycle()).toEqual({
      examined: 1,
      completed: 0,
      retained: 1,
      stale: 0,
    });
  });
  it('should propagate fatal programming errors instead of treating them as retryable absence', async () => {
    const fatal = new TypeError('coding failure');
    storage.headObject.mockRejectedValue(fatal);
    await expect(service.cycle()).rejects.toBe(fatal);
    expect(store.finish).not.toHaveBeenCalled();
    expect(store.defer).not.toHaveBeenCalled();
  });
  it('should propagate database failure without a blind retry loop or raw error logging', async () => {
    const fatal = new Error('database failure');
    store.claimNextReconciliation.mockReset().mockRejectedValue(fatal);
    await expect(service.run(new AbortController().signal)).rejects.toBe(fatal);
    expect(store.claimNextReconciliation).toHaveBeenCalledTimes(1);
    expect(storage.headObject).not.toHaveBeenCalled();
  });
  it('should stop after an in-flight HEAD settles without turning shutdown into a completion proof', async () => {
    const stop = new AbortController();
    storage.headObject.mockImplementation(() => {
      stop.abort();
      return Promise.resolve(head);
    });
    expect(await service.cycle(stop.signal)).toMatchObject({
      completed: 0,
      retained: 1,
    });
    expect(store.finish).not.toHaveBeenCalled();
    expect(store.claimNextReconciliation).toHaveBeenCalledTimes(1);
  });
  it('should poll serially every 30 seconds only when explicitly run, and stop without a further claim', async () => {
    jest.useFakeTimers();
    const stop = new AbortController();
    const pending = service.run(stop.signal);
    await jest.advanceTimersByTimeAsync(0);
    expect(store.finish).toHaveBeenCalledTimes(1);
    const calls = store.claimNextReconciliation.mock.calls.length;
    await jest.advanceTimersByTimeAsync(defaults.reconcileSeconds * 1000 - 1);
    expect(store.claimNextReconciliation).toHaveBeenCalledTimes(calls);
    await jest.advanceTimersByTimeAsync(1);
    expect(store.claimNextReconciliation).toHaveBeenCalledTimes(calls + 1);
    stop.abort();
    await pending;
    expect(jest.getTimerCount()).toBe(0);
  });
});
