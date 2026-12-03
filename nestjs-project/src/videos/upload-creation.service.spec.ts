import { Test, type TestingModule } from '@nestjs/testing';
import { UploadCreationService } from './upload-creation.service';
import { UploadCreationStoreService } from './upload-creation-store.service';
import { VideosService } from './videos.service';
import { ChannelsService } from '../channels/channels.service';
import {
  ResourceAdmissionService,
  StorageUnavailableException,
} from '../processing/resource-admission.service';
import {
  StorageService,
  StorageOperationException,
} from '../storage/storage.service';
import { UPLOAD_CREATION_OPTIONS } from './videos.constants';
import type { UploadCreationInput } from './videos.types';

describe('UploadCreationService', () => {
  let module: TestingModule;
  let service: UploadCreationService;
  const binding = { videoId: 'video', sessionId: 'session', generation: 1 };
  const snapshot = {
    ...binding,
    originalKey: 'private-key',
    expectedSize: '3',
    partSize: 67108864,
    partCount: 1,
    expiresAt: new Date('2030-01-01'),
    status: 'initiating',
    videoStatus: 'draft',
  };
  const store = {
    createDraft: jest.fn(),
    claim: jest.fn(),
    finish: jest.fn(),
    defer: jest.fn(),
    heartbeat: jest.fn(),
    currentUpload: jest.fn(),
  };
  const videos = { ownedSession: jest.fn(), creationResult: jest.fn() };
  const channels = { findByUserId: jest.fn(), createChannel: jest.fn() };
  const admission = {
    resumeInitiation: jest.fn(),
    markExternalWriter: jest.fn(),
    heartbeat: jest.fn(),
  };
  const storage = {
    createMultipart: jest.fn(),
    listMultipartForKey: jest.fn(),
    listParts: jest.fn(),
    abortMultipart: jest.fn(),
  };
  const claim = { id: 'claim', fence: '1', deviceGroup: 'measured-storage' };
  beforeEach(async () => {
    jest.resetAllMocks();
    channels.findByUserId.mockResolvedValue({ id: 'channel' });
    store.createDraft.mockResolvedValue(snapshot);
    videos.ownedSession.mockResolvedValue(snapshot);
    videos.creationResult.mockResolvedValue({
      videoId: 'video',
      sessionId: 'session',
      status: 'initiating',
    });
    store.claim.mockResolvedValue({ token: 'token', reconcile: false });
    admission.resumeInitiation.mockResolvedValue(claim);
    admission.markExternalWriter.mockResolvedValue({ ...claim, fence: '2' });
    admission.heartbeat.mockResolvedValue({ ...claim, fence: '3' });
    storage.createMultipart.mockResolvedValue('private-upload-id');
    storage.listMultipartForKey.mockResolvedValue([]);
    store.finish.mockResolvedValue(true);
    store.currentUpload.mockResolvedValue('winner');
    module = await Test.createTestingModule({
      providers: [
        UploadCreationService,
        { provide: UploadCreationStoreService, useValue: store },
        { provide: VideosService, useValue: videos },
        { provide: ChannelsService, useValue: channels },
        { provide: ResourceAdmissionService, useValue: admission },
        { provide: StorageService, useValue: storage },
        {
          provide: UPLOAD_CREATION_OPTIONS,
          useValue: { storageTarget: 'storage' },
        },
      ],
    }).compile();
    service = module.get(UploadCreationService);
  });
  afterEach(async () => {
    await module.close();
  });
  it('persists an explicit trimmed title rather than the filename', async () => {
    await service.create('owner', {
      size: '3',
      filename: 'clip.mp4',
      ...{ title: '  My video  ' },
    });
    expect(store.createDraft).toHaveBeenCalledWith('channel', '3', 'My video');
  });
  it.each([undefined, null, '', ' \t\n ', 'x'.repeat(256), 42])(
    'rejects invalid title %p before lookup, draft or remote I/O',
    async (title) => {
      await expect(
        service.create('owner', {
          size: '3',
          filename: 'clip.mp4',
          ...{ title },
        } as unknown as UploadCreationInput),
      ).rejects.toMatchObject({
        errorCode: 'INVALID_VIDEO_TITLE',
        httpStatus: 400,
      });
      expect(channels.findByUserId).not.toHaveBeenCalled();
      expect(store.createDraft).not.toHaveBeenCalled();
      expect(storage.createMultipart).not.toHaveBeenCalled();
    },
  );
  it('commits before admission and external create, never creates a channel or signs a URL', async () => {
    await service.create('owner', {
      title: 'Clip',
      size: '3',
      filename: 'clip.mp4',
    });
    expect(store.createDraft.mock.invocationCallOrder[0]).toBeLessThan(
      admission.resumeInitiation.mock.invocationCallOrder[0],
    );
    expect(
      admission.markExternalWriter.mock.invocationCallOrder[0],
    ).toBeLessThan(storage.createMultipart.mock.invocationCallOrder[0]);
    expect(channels.findByUserId).toHaveBeenCalledWith('owner');
    expect(channels.createChannel).not.toHaveBeenCalled();
    expect(store.finish).toHaveBeenCalledWith(
      snapshot,
      'token',
      'private-upload-id',
    );
  });
  it('returns durable initiating IDs on postcommit storage failure and leaves recovery intent', async () => {
    storage.createMultipart.mockRejectedValue(new StorageOperationException());
    expect(
      await service.create('owner', {
        title: 'Clip',
        size: '3',
        filename: 'clip.mp4',
      }),
    ).toMatchObject({
      videoId: 'video',
      sessionId: 'session',
      status: 'initiating',
    });
    expect(store.defer).toHaveBeenCalledWith(snapshot, 'token', false);
    expect(store.finish).not.toHaveBeenCalled();
  });
  it('capacity denial retains draft but does not touch MinIO, and permits a fresh later attempt', async () => {
    admission.resumeInitiation.mockRejectedValue(
      new StorageUnavailableException(),
    );
    await service.create('owner', {
      title: 'Clip',
      size: '3',
      filename: 'clip.mp4',
    });
    expect(storage.createMultipart).not.toHaveBeenCalled();
    expect(storage.listMultipartForKey).not.toHaveBeenCalled();
    expect(store.defer).toHaveBeenCalledWith(snapshot, 'token', true);
  });
  it('precommit failure is not a created result and performs no remote I/O', async () => {
    const failure = new Error('commit failed');
    store.createDraft.mockRejectedValue(failure);
    await expect(
      service.create('owner', {
        title: 'Clip',
        size: '3',
        filename: 'clip.mp4',
      }),
    ).rejects.toBe(failure);
    expect(videos.creationResult).not.toHaveBeenCalled();
    expect(storage.createMultipart).not.toHaveBeenCalled();
  });

  it('postcommit persistence failure still returns recoverable committed IDs, not a hidden draft', async () => {
    store.finish.mockRejectedValue(new Error('DB commit ACK lost'));
    expect(
      await service.create('owner', {
        title: 'Clip',
        size: '3',
        filename: 'clip.mp4',
      }),
    ).toMatchObject({
      videoId: 'video',
      sessionId: 'session',
      status: 'initiating',
    });
  });

  it('postcommit DB unavailability during result read returns the committed snapshot', async () => {
    storage.createMultipart.mockRejectedValue(new StorageOperationException());
    videos.creationResult.mockRejectedValue(new Error('DB offline'));
    expect(
      await service.create('owner', {
        title: 'Clip',
        size: '3',
        filename: 'clip.mp4',
      }),
    ).toMatchObject({
      videoId: 'video',
      sessionId: 'session',
      status: 'initiating',
      location: '/videos/video',
    });
  });
  it('rejects missing channel instead of creating one in the videos domain', async () => {
    channels.findByUserId.mockResolvedValue(null);
    await expect(
      service.create('owner', {
        title: 'Clip',
        size: '3',
        filename: 'clip.mp4',
      }),
    ).rejects.toMatchObject({
      errorCode: 'CHANNEL_NOT_AVAILABLE',
      httpStatus: 409,
    });
    expect(store.createDraft).not.toHaveBeenCalled();
  });
  it.each(['0', '-1', '01', '1.5', '10000000001', '', '1e3'])(
    'rejects invalid size %s before channel lookup',
    async (size) => {
      await expect(
        service.create('owner', { title: 'Clip', size, filename: 'clip.mp4' }),
      ).rejects.toMatchObject({ errorCode: 'INVALID_UPLOAD_SIZE' });
      expect(channels.findByUserId).not.toHaveBeenCalled();
    },
  );
  it('lost initiation with empty discovery is unresolved, not permission to create a duplicate', async () => {
    store.claim.mockResolvedValue({ token: 'token', reconcile: true });
    await expect(
      service.resume('owner', 'video', 'session'),
    ).rejects.toMatchObject({ errorCode: 'STORAGE_UNAVAILABLE' });
    expect(storage.createMultipart).not.toHaveBeenCalled();
    expect(store.defer).toHaveBeenCalledWith(snapshot, 'token', false);
  });
  it('adopts a discovered upload and persists CAS before cleaning only duplicate IDs', async () => {
    store.claim.mockResolvedValue({ token: 'token', reconcile: true });
    storage.listMultipartForKey.mockResolvedValue(['winner', 'duplicate']);
    await service.resume('owner', 'video', 'session');
    expect(store.finish).toHaveBeenCalledWith(snapshot, 'token', 'winner');
    expect(storage.abortMultipart).toHaveBeenCalledWith(
      'private-key',
      'duplicate',
    );
    expect(storage.abortMultipart).not.toHaveBeenCalledWith(
      'private-key',
      'winner',
    );
    expect(store.finish.mock.invocationCallOrder[0]).toBeLessThan(
      storage.abortMultipart.mock.invocationCallOrder[0],
    );
  });
  it('CAS loss never aborts the possible winning multipart or creates another one', async () => {
    store.finish.mockResolvedValue(false);
    await expect(
      service.resume('owner', 'video', 'session'),
    ).rejects.toMatchObject({ errorCode: 'UPLOAD_STATE_CONFLICT' });
    expect(storage.abortMultipart).not.toHaveBeenCalled();
  });
  it('uploading resume is idempotent and does not call MinIO', async () => {
    videos.ownedSession.mockResolvedValue({ ...snapshot, status: 'uploading' });
    await service.resume('owner', 'video', 'session');
    expect(store.claim).not.toHaveBeenCalled();
    expect(storage.createMultipart).not.toHaveBeenCalled();
  });

  it('failed duplicate cleanup remains recoverable on uploading resume without another create', async () => {
    store.claim.mockResolvedValue({ token: 'token', reconcile: true });
    storage.listMultipartForKey.mockResolvedValue(['winner', 'duplicate']);
    storage.abortMultipart.mockRejectedValueOnce(
      new StorageOperationException(),
    );
    await expect(
      service.resume('owner', 'video', 'session'),
    ).rejects.toMatchObject({ errorCode: 'STORAGE_UNAVAILABLE' });
    expect(store.finish).toHaveBeenCalledWith(snapshot, 'token', 'winner');
    videos.ownedSession.mockResolvedValue({ ...snapshot, status: 'uploading' });
    store.currentUpload.mockResolvedValue('winner');
    await service.resume('owner', 'video', 'session');
    expect(storage.abortMultipart).toHaveBeenCalledTimes(2);
    expect(storage.createMultipart).not.toHaveBeenCalled();
  });
  it('active claim conflict occurs before admission or MinIO', async () => {
    store.claim.mockResolvedValue(null);
    await expect(
      service.resume('owner', 'video', 'session'),
    ).rejects.toMatchObject({ errorCode: 'UPLOAD_STATE_CONFLICT' });
    expect(admission.resumeInitiation).not.toHaveBeenCalled();
  });

  it('renews both fenced claims before remote I/O and stops on heartbeat loss', async () => {
    store.heartbeat.mockRejectedValue(new StorageOperationException());
    await expect(
      service.resume('owner', 'video', 'session'),
    ).rejects.toMatchObject({ errorCode: 'STORAGE_UNAVAILABLE' });
    expect(storage.createMultipart).not.toHaveBeenCalled();
    expect(store.defer).toHaveBeenCalledWith(snapshot, 'token', true);
  });

  it('uses the writer fence returned by admission for renewal', async () => {
    await service.create('owner', {
      title: 'Clip',
      size: '3',
      filename: 'clip.mp4',
    });
    expect(admission.heartbeat).toHaveBeenCalledWith({ ...claim, fence: '2' });
    expect(store.heartbeat.mock.invocationCallOrder[0]).toBeLessThan(
      storage.createMultipart.mock.invocationCallOrder[0],
    );
  });

  it('does not finalize after losing a periodic heartbeat while create is outstanding', async () => {
    jest.useFakeTimers();
    let acknowledge!: (id: string) => void;
    let started!: () => void;
    const remoteStarted = new Promise<void>((resolve) => {
      started = resolve;
    });
    storage.createMultipart.mockImplementationOnce(async () => {
      started();
      return await new Promise<string>((resolve) => {
        acknowledge = resolve;
      });
    });
    store.heartbeat
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('lease lost'));
    try {
      const resumed = service.resume('owner', 'video', 'session');
      const rejected = expect(resumed).rejects.toMatchObject({
        errorCode: 'STORAGE_UNAVAILABLE',
      });
      await remoteStarted;
      await jest.advanceTimersByTimeAsync(15000);
      acknowledge('late-upload');
      await rejected;
      expect(store.finish).not.toHaveBeenCalled();
      expect(storage.abortMultipart).not.toHaveBeenCalled();
      expect(store.defer).toHaveBeenCalledWith(snapshot, 'token', false);
      expect(jest.getTimerCount()).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });
});
