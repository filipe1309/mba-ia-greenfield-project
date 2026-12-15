import { Test, type TestingModule } from '@nestjs/testing';
import { UploadCompletionService } from './upload-completion.service';
import { UploadCompletionStoreService } from './upload-completion-store.service';
import { VideosService } from './videos.service';
import {
  StorageService,
  StorageObjectNotFoundException,
  StorageOperationException,
  CompletionNotSentException,
} from '../storage/storage.service';
import type { UploadSnapshot } from './videos.types';

// Authored before implementation; RED/GREEN execution explicitly deferred by
// the user's 2026-12-01 offline approval. These are not verified tests.
describe('UploadCompletionService', () => {
  let module: TestingModule;
  let service: UploadCompletionService;
  const videos = { ownedSession: jest.fn() };
  const store = {
    claim: jest.fn(),
    freeze: jest.fn(),
    finish: jest.fn(),
    defer: jest.fn(),
    heartbeat: jest.fn(),
    unfreezeNotSent: jest.fn(),
  };
  const storage = {
    listParts: jest.fn(),
    completeMultipart: jest.fn(),
    headObject: jest.fn(),
  };
  const parts = [{ partNumber: 1, etag: '"part"' }];
  const snapshot: UploadSnapshot = {
    videoId: 'v',
    sessionId: 's',
    generation: 1,
    originalKey: 'videos/v/g1/original',
    expectedSize: '3',
    partSize: 67108864,
    partCount: 1,
    expiresAt: new Date('2026-12-02T00:00:00Z'),
    status: 'uploading',
    videoStatus: 'draft',
  };
  const head = {
    key: snapshot.originalKey,
    size: 3,
    etag: '"object"',
    metadata: {
      'video-id': 'v',
      'session-id': 's',
      generation: '1',
      'declared-size': '3',
    },
  };
  beforeAll(async () => {
    module = await Test.createTestingModule({
      providers: [
        UploadCompletionService,
        { provide: VideosService, useValue: videos },
        { provide: UploadCompletionStoreService, useValue: store },
        { provide: StorageService, useValue: storage },
      ],
    }).compile();
    service = module.get(UploadCompletionService);
  });
  beforeEach(() => {
    jest.resetAllMocks();
    videos.ownedSession.mockResolvedValue(snapshot);
    store.claim.mockResolvedValue({
      token: 'token',
      uploadId: 'remote',
      recovering: false,
      status: 'uploading',
      videoStatus: 'draft',
    });
    store.finish.mockResolvedValue({
      videoId: 'v',
      sessionId: 's',
      status: 'completed',
      videoStatus: 'processing',
    });
    storage.listParts.mockResolvedValue([{ ...parts[0], size: 3 }]);
    storage.completeMultipart.mockResolvedValue({ etag: head.etag });
    storage.headObject.mockRejectedValueOnce(
      new StorageObjectNotFoundException(),
    );
    storage.headObject.mockResolvedValue(head);
  });
  afterAll(async () => {
    await module.close();
  });

  it('should validate parts before freezing and commit only after the matching HEAD', async () => {
    storage.listParts.mockImplementation(() => {
      expect(store.freeze).not.toHaveBeenCalled();
      return [{ ...parts[0], size: 3 }];
    });
    storage.completeMultipart.mockImplementation(() => {
      expect(store.freeze).toHaveBeenCalledWith(snapshot, 'token', parts);
      expect(store.finish).not.toHaveBeenCalled();
      return { etag: head.etag };
    });
    expect(await service.complete('u', 'v', 's', parts)).toMatchObject({
      status: 'completed',
      videoStatus: 'processing',
    });
    expect(store.finish).toHaveBeenCalledWith(snapshot, 'token');
  });
  it.each(
    [
      [{ partNumber: 1, etag: '"part"', size: 2 }],
      [{ partNumber: 2, etag: '"part"', size: 3 }],
      [{ partNumber: 1, etag: '"other"', size: 3 }],
      [],
    ].map((stored) => [stored]),
  )('should not freeze or complete divergent real parts %p', async (stored) => {
    storage.listParts.mockResolvedValue(stored);
    await expect(service.complete('u', 'v', 's', parts)).rejects.toMatchObject({
      errorCode: 'UPLOAD_MANIFEST_CONFLICT',
    });
    expect(store.freeze).not.toHaveBeenCalled();
    expect(storage.completeMultipart).not.toHaveBeenCalled();
    expect(store.defer).toHaveBeenCalledWith(snapshot, 'token');
  });
  it('should preserve ownership errors before any storage or claim', async () => {
    videos.ownedSession.mockRejectedValue(new Error('not owned'));
    await expect(service.complete('other', 'v', 's', parts)).rejects.toThrow(
      'not owned',
    );
    expect(store.claim).not.toHaveBeenCalled();
    expect(storage.headObject).not.toHaveBeenCalled();
  });
  it('should replay the current durable state without storage or a new intent', async () => {
    store.claim.mockResolvedValue({
      token: null,
      status: 'completed',
      videoStatus: 'ready',
    });
    expect(await service.complete('u', 'v', 's', parts)).toEqual({
      videoId: 'v',
      sessionId: 's',
      status: 'completed',
      videoStatus: 'ready',
    });
    expect(storage.headObject).not.toHaveBeenCalled();
    expect(store.finish).not.toHaveBeenCalled();
  });
  it('should recover a lost complete ACK only from identity and size confirmed by HEAD', async () => {
    storage.completeMultipart.mockRejectedValue(
      new StorageOperationException(),
    );
    await service.complete('u', 'v', 's', parts);
    expect(store.finish).toHaveBeenCalledTimes(1);
  });
  it.each([
    { ...head, size: 4 },
    { ...head, key: 'other' },
    { ...head, metadata: { ...head.metadata, 'session-id': 'other' } },
    { ...head, metadata: { ...head.metadata, generation: '2' } },
    { ...head, metadata: { ...head.metadata, 'declared-size': '4' } },
    { ...head, metadata: { ...head.metadata, 'video-id': 'other' } },
  ])(
    'should retain completing intent on an inconsistent HEAD %p',
    async (wrong) => {
      storage.headObject.mockReset().mockResolvedValue(wrong);
      store.claim.mockResolvedValue({
        token: 'token',
        uploadId: 'remote',
        recovering: true,
      });
      await expect(
        service.complete('u', 'v', 's', parts),
      ).rejects.toMatchObject({
        errorCode: 'STORAGE_UNAVAILABLE',
      });
      expect(store.finish).not.toHaveBeenCalled();
      expect(storage.completeMultipart).not.toHaveBeenCalled();
    },
  );
  it('should never overwrite an original discovered before a first completion attempt', async () => {
    storage.headObject.mockReset().mockResolvedValue(head);
    await expect(service.complete('u', 'v', 's', parts)).rejects.toMatchObject({
      errorCode: 'STORAGE_UNAVAILABLE',
    });
    expect(storage.completeMultipart).not.toHaveBeenCalled();
  });
  it('should retain ambiguity when neither complete nor HEAD confirms an object', async () => {
    storage.completeMultipart.mockRejectedValue(
      new StorageOperationException(),
    );
    storage.headObject
      .mockReset()
      .mockRejectedValue(new StorageObjectNotFoundException());
    await expect(service.complete('u', 'v', 's', parts)).rejects.toMatchObject({
      errorCode: 'STORAGE_UNAVAILABLE',
    });
    expect(store.finish).not.toHaveBeenCalled();
    expect(store.defer).toHaveBeenCalled();
  });
  it('should recover a frozen completion after the session deadline, without another complete', async () => {
    store.claim.mockResolvedValue({
      token: 'new',
      uploadId: 'remote',
      recovering: true,
    });
    storage.headObject.mockReset().mockResolvedValue(head);
    await service.complete('u', 'v', 's', parts);
    expect(storage.completeMultipart).not.toHaveBeenCalled();
    expect(store.finish).toHaveBeenCalledWith(snapshot, 'new');
  });
  it('should not reissue Complete when a previous frozen operation has no visible object yet', async () => {
    store.claim.mockResolvedValue({
      token: 'new',
      uploadId: 'remote',
      recovering: true,
    });
    storage.headObject
      .mockReset()
      .mockRejectedValue(new StorageObjectNotFoundException());
    await expect(service.complete('u', 'v', 's', parts)).rejects.toMatchObject({
      errorCode: 'STORAGE_UNAVAILABLE',
    });
    expect(storage.listParts).not.toHaveBeenCalled();
    expect(storage.completeMultipart).not.toHaveBeenCalled();
    expect(store.finish).not.toHaveBeenCalled();
    expect(store.unfreezeNotSent).not.toHaveBeenCalled();
  });
  it('should unfreeze only an explicit adapter not-sent result with the same live token', async () => {
    storage.completeMultipart.mockRejectedValueOnce(
      new CompletionNotSentException(false),
    );
    await expect(service.complete('u', 'v', 's', parts)).rejects.toMatchObject({
      errorCode: 'STORAGE_UNAVAILABLE',
    });
    expect(store.unfreezeNotSent).toHaveBeenCalledWith(
      snapshot,
      'token',
      parts,
    );
    expect(store.finish).not.toHaveBeenCalled();
    expect(storage.headObject).toHaveBeenCalledTimes(1);
  });
  it('should map explicitly not-sent changed parts to conflict after fenced unfreeze', async () => {
    storage.completeMultipart.mockRejectedValueOnce(
      new CompletionNotSentException(true),
    );
    await expect(service.complete('u', 'v', 's', parts)).rejects.toMatchObject({
      errorCode: 'UPLOAD_MANIFEST_CONFLICT',
    });
    expect(store.unfreezeNotSent).toHaveBeenCalledWith(
      snapshot,
      'token',
      parts,
    );
  });
  it('should never unfreeze an ambiguous Complete error', async () => {
    storage.completeMultipart.mockRejectedValueOnce(
      new StorageOperationException(),
    );
    storage.headObject
      .mockReset()
      .mockRejectedValue(new StorageObjectNotFoundException());
    await expect(service.complete('u', 'v', 's', parts)).rejects.toThrow();
    expect(store.unfreezeNotSent).not.toHaveBeenCalled();
  });
  it('should renew completion while remote work is pending and join renewal before finish', async () => {
    jest.useFakeTimers();
    let resolve!: (value: { etag: string }) => void;
    let entered!: () => void;
    const waiting = new Promise<void>((done) => {
      entered = done;
    });
    storage.completeMultipart.mockImplementation(() => {
      entered();
      return new Promise<{ etag: string }>((done) => {
        resolve = done;
      });
    });
    const completing = service.complete('u', 'v', 's', parts);
    try {
      await waiting;
      await jest.advanceTimersByTimeAsync(15000);
      expect(store.heartbeat).toHaveBeenCalledWith(snapshot, 'token');
      expect(store.finish).not.toHaveBeenCalled();
      resolve({ etag: head.etag });
      await completing;
      expect(store.finish).toHaveBeenCalledTimes(1);
      expect(jest.getTimerCount()).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });
  it('should retain the frozen intent and refuse commit after heartbeat failure even if remote Complete later resolves', async () => {
    jest.useFakeTimers();
    let resolve!: (value: { etag: string }) => void;
    let entered!: () => void;
    const waiting = new Promise<void>((done) => {
      entered = done;
    });
    storage.completeMultipart.mockImplementation(() => {
      entered();
      return new Promise<{ etag: string }>((done) => {
        resolve = done;
      });
    });
    store.heartbeat.mockRejectedValueOnce(
      new Error('completion ownership lost'),
    );
    const completing = service.complete('u', 'v', 's', parts);
    const rejected = expect(completing).rejects.toThrow(
      'completion ownership lost',
    );
    try {
      await waiting;
      await jest.advanceTimersByTimeAsync(15000);
      resolve({ etag: head.etag });
      await rejected;
      expect(store.finish).not.toHaveBeenCalled();
      expect(store.unfreezeNotSent).not.toHaveBeenCalled();
      expect(store.defer).toHaveBeenCalledWith(snapshot, 'token');
    } finally {
      jest.useRealTimers();
    }
  });
  it('should reject a mismatching ACK ETag even when HEAD otherwise matches', async () => {
    storage.completeMultipart.mockResolvedValue({ etag: '"different"' });
    await expect(service.complete('u', 'v', 's', parts)).rejects.toMatchObject({
      errorCode: 'STORAGE_UNAVAILABLE',
    });
    expect(store.finish).not.toHaveBeenCalled();
  });
  it('should propagate a lost database CAS rather than return a false202', async () => {
    store.finish.mockRejectedValue(new Error('stale claim'));
    await expect(service.complete('u', 'v', 's', parts)).rejects.toThrow(
      'stale claim',
    );
    expect(store.defer).toHaveBeenCalled();
  });
  it('should snapshot client manifest before awaiting the exclusive claim', async () => {
    const mutable = [{ partNumber: 1, etag: '"part"' }];
    store.claim.mockImplementation(() => {
      mutable[0].etag = '"changed-after-claim"';
      return { token: 'token', uploadId: 'remote', recovering: false };
    });
    await service.complete('u', 'v', 's', mutable);
    expect(store.freeze).toHaveBeenCalledWith(snapshot, 'token', parts);
    expect(storage.completeMultipart).toHaveBeenCalledWith(
      snapshot.originalKey,
      'remote',
      3,
      parts,
      expect.any(AbortSignal),
    );
  });
});
