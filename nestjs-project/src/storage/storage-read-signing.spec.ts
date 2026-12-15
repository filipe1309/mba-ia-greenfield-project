import { Test, type TestingModule } from '@nestjs/testing';
import {
  GetObjectCommand,
  HeadObjectCommand,
  type S3Client,
} from '@aws-sdk/client-s3';
import storageConfig from '../config/storage.config';
import {
  STORAGE_INTERNAL_CLIENT,
  STORAGE_PUBLIC_CLIENT,
  STORAGE_PRESIGN,
} from './storage.constants';
import { StorageService } from './storage.service';

describe('StorageService ready artifact signing', () => {
  let module: TestingModule;
  let service: StorageService;
  const presign = jest.fn<
    Promise<string>,
    [S3Client, GetObjectCommand | HeadObjectCommand, { expiresIn: number }]
  >();
  const internal = { send: jest.fn(), destroy: jest.fn() };
  const publicClient = { send: jest.fn(), destroy: jest.fn() };
  const key = 'private/normalized/playback.mp4';
  beforeEach(async () => {
    jest.resetAllMocks();
    presign.mockResolvedValue('https://storage.example/signed');
    module = await Test.createTestingModule({
      providers: [
        StorageService,
        { provide: storageConfig.KEY, useValue: { bucket: 'streamtube-test' } },
        { provide: STORAGE_INTERNAL_CLIENT, useValue: internal },
        { provide: STORAGE_PUBLIC_CLIENT, useValue: publicClient },
        { provide: STORAGE_PRESIGN, useValue: presign },
      ],
    }).compile();
    service = module.get(StorageService);
  });
  afterEach(async () => {
    await module.close();
  });

  it.each(['GET', 'HEAD'] as const)(
    'signs %s itself for 300s with destination type/disposition and no Range',
    async (method) => {
      const options = { contentType: 'video/mp4', filename: 'Café 💻.mp4' };
      if (method === 'GET') await service.signGet(key, 'attachment', options);
      else
        await service.signHead(key, { ...options, disposition: 'attachment' });
      const [client, command, signing] = presign.mock.calls[0];
      expect(client).toBe(publicClient);
      expect(command).toBeInstanceOf(
        method === 'GET' ? GetObjectCommand : HeadObjectCommand,
      );
      expect(signing).toEqual({ expiresIn: 300 });
      expect(command.input).toMatchObject({
        Bucket: 'streamtube-test',
        Key: key,
        ResponseContentType: 'video/mp4',
        ResponseContentDisposition:
          'attachment; filename="Caf_ __.mp4"; filename*=UTF-8\'\'Caf%C3%A9%20%F0%9F%92%BB.mp4',
      });
      expect(command.input).not.toHaveProperty('Range');
      expect(internal.send).not.toHaveBeenCalled();
      expect(publicClient.send).not.toHaveBeenCalled();
    },
  );
  it('keeps existing callers compatible and never hand-rolls signatures', async () => {
    await service.signGet(key);
    expect(presign.mock.calls[0][1].input.ResponseContentDisposition).toBe(
      'inline',
    );
    await service.signHead(key);
    expect(presign.mock.calls[1][1].input).toEqual({
      Bucket: 'streamtube-test',
      Key: key,
    });
  });
  it('escapes RFC5987 special characters and cannot inject destination headers', async () => {
    await service.signGet(key, 'attachment', {
      contentType: 'video/mp4',
      filename: 'a"\r\n/\\💻\'()*.mp4',
    });
    const value = presign.mock.calls[0][1].input.ResponseContentDisposition!;
    expect(value).not.toMatch(/[\r\n]/);
    expect(value).toContain('%27%28%29%2A.mp4');
    expect(value).toContain("filename*=UTF-8''");
  });
  it.each(['GET', 'HEAD'] as const)(
    'redacts SDK errors for %s rather than leaking bearer URLs or credentials',
    async (method) => {
      presign.mockRejectedValue(
        new Error('secret X-Amz-Signature=do-not-leak'),
      );
      const result =
        method === 'GET' ? service.signGet(key) : service.signHead(key);
      await expect(result).rejects.toMatchObject({
        errorCode: 'STORAGE_UNAVAILABLE',
        httpStatus: 503,
        message: 'Storage operation is temporarily unavailable',
      });
    },
  );
});
