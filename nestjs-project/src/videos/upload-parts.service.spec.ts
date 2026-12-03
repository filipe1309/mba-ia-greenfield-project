import { Test, type TestingModule } from '@nestjs/testing';
import { createHash } from 'node:crypto';
import { UploadPartsService } from './upload-parts.service';
import { VideosService } from './videos.service';
import { UploadCreationService } from './upload-creation.service';
import { UploadControlStoreService } from './upload-control-store.service';
import { ResourceAdmissionService } from '../processing/resource-admission.service';
import { StorageService } from '../storage/storage.service';
import { UPLOAD_CREATION_OPTIONS } from './videos.constants';
import type { UploadSnapshot } from './videos.types';

describe('UploadPartsService', () => {
  let module: TestingModule;
  let service: UploadPartsService;
  const videos = { ownedSession: jest.fn() };
  const storage = { signPart: jest.fn(), listParts: jest.fn() };
  const store = { claim: jest.fn(), finish: jest.fn(), defer: jest.fn() };
  const admission = { resumeUpload: jest.fn(), markExternalWriter: jest.fn() };
  const creation = { resume: jest.fn() };
  const part = {
    partNumber: 1,
    contentMD5: createHash('md5').update('abc').digest('base64'),
  };
  beforeAll(async () => {
    module = await Test.createTestingModule({
      providers: [
        UploadPartsService,
        { provide: VideosService, useValue: videos },
        { provide: StorageService, useValue: storage },
        { provide: UploadControlStoreService, useValue: store },
        { provide: ResourceAdmissionService, useValue: admission },
        { provide: UploadCreationService, useValue: creation },
        {
          provide: UPLOAD_CREATION_OPTIONS,
          useValue: { storageTarget: 'storage' },
        },
      ],
    }).compile();
    service = module.get(UploadPartsService);
  });
  beforeEach(() => {
    jest.resetAllMocks();
    const snapshot: UploadSnapshot = {
      videoId: 'v',
      sessionId: 's',
      generation: 1,
      originalKey: 'key',
      expectedSize: '3',
      partSize: 67108864,
      partCount: 1,
      expiresAt: new Date(Date.now() + 86400000),
      status: 'uploading',
      videoStatus: 'draft',
    };
    videos.ownedSession.mockResolvedValue(snapshot);
    store.claim.mockResolvedValue({ token: 'token', uploadId: 'remote' });
    admission.resumeUpload.mockResolvedValue({
      id: 'reservation',
      fence: '1',
      deviceGroup: 'device',
    });
  });
  afterAll(async () => {
    await module.close();
  });
  it('does not sign or touch admission for invalid geometry', async () => {
    await expect(
      service.sign('u', 'v', 's', [{ ...part, partNumber: 2 }]),
    ).rejects.toMatchObject({ errorCode: 'INVALID_UPLOAD_PARTS' });
    expect(admission.resumeUpload).not.toHaveBeenCalled();
    expect(storage.signPart).not.toHaveBeenCalled();
  });
  it('does not expose a URL when admission denies capacity', async () => {
    admission.resumeUpload.mockRejectedValue(new Error('denied'));
    await expect(service.sign('u', 'v', 's', [part])).rejects.toThrow('denied');
    expect(storage.signPart).not.toHaveBeenCalled();
    expect(store.defer).toHaveBeenCalledWith(expect.anything(), 'token');
  });
  it('persists external uncertainty before invoking the signer and propagates signing failure', async () => {
    storage.signPart.mockImplementation(() => {
      expect(admission.markExternalWriter).toHaveBeenCalled();
      throw new Error('signing failed');
    });
    await expect(service.sign('u', 'v', 's', [part])).rejects.toThrow(
      'signing failed',
    );
    expect(store.finish).not.toHaveBeenCalled();
  });
  it('does not turn a failed final CAS into a successful list response', async () => {
    storage.listParts.mockResolvedValue([
      { partNumber: 1, etag: 'etag', size: 3 },
    ]);
    store.finish.mockRejectedValue(new Error('lost claim'));
    await expect(service.list('u', 'v', 's')).rejects.toThrow('lost claim');
    expect(store.defer).toHaveBeenCalled();
  });
});
