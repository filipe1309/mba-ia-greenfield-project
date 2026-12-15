import { Test, type TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { ChannelsService } from '../channels/channels.service';
import {
  StorageOperationException,
  StorageService,
} from '../storage/storage.service';
import { VideoReadService } from './video-read.service';

describe('VideoReadService', () => {
  let module: TestingModule;
  let service: VideoReadService;
  const userId = '11111111-1111-4111-8111-111111111111';
  const videoId = '22222222-2222-4222-8222-222222222222';
  const channelId = '33333333-3333-4333-8333-333333333333';
  const findOne = jest.fn();
  const database = { getRepository: jest.fn(() => ({ findOne })) };
  const channels = { findByUserId: jest.fn() };
  const storage = {
    signGet: jest.fn<
      ReturnType<StorageService['signGet']>,
      Parameters<StorageService['signGet']>
    >(),
    signHead: jest.fn<
      ReturnType<StorageService['signHead']>,
      Parameters<StorageService['signHead']>
    >(),
  };
  const ready = () => ({
    id: videoId,
    title: 'Aula de vídeo',
    status: 'ready',
    playback_key: 'private/g1/f2/playback.mp4',
    thumbnail_key: 'private/g1/f2/thumbnail.jpg',
    original_key: 'NEVER_SIGN_OR_RETURN_ORIGINAL',
    metadata: { credential: 'NEVER_RETURN_METADATA' },
  });

  beforeEach(async () => {
    jest.resetAllMocks();
    database.getRepository.mockReturnValue({ findOne });
    channels.findByUserId.mockResolvedValue({ id: channelId });
    findOne.mockResolvedValue(ready());
    storage.signGet.mockResolvedValue('https://storage.example/opaque-get');
    storage.signHead.mockResolvedValue('https://storage.example/opaque-head');
    module = await Test.createTestingModule({
      providers: [
        VideoReadService,
        { provide: DataSource, useValue: database },
        { provide: ChannelsService, useValue: channels },
        { provide: StorageService, useValue: storage },
      ],
    }).compile();
    service = module.get(VideoReadService);
  });
  afterEach(async () => {
    await module.close();
  });

  it('scopes the explicit private output projection to both opaque video ID and owner channel', async () => {
    const result = await service.resolve(userId, videoId, 'stream', 'GET');
    expect(findOne).toHaveBeenCalledWith({
      where: { id: videoId, channel_id: channelId },
      select: {
        id: true,
        title: true,
        status: true,
        playback_key: true,
        thumbnail_key: true,
      },
    });
    expect(result).toEqual({ url: 'https://storage.example/opaque-get' });
    expect(storage.signGet).toHaveBeenCalledWith(
      ready().playback_key,
      'inline',
      {
        contentType: 'video/mp4',
        filename: 'Aula de vídeo.mp4',
      },
    );
  });

  it.each(['draft', 'processing', 'failed'])(
    'never signs %s, even for its owner',
    async (status) => {
      findOne.mockResolvedValue({ ...ready(), status });
      await expect(
        service.resolve(userId, videoId, 'stream', 'GET'),
      ).rejects.toMatchObject({
        httpStatus: 409,
        errorCode: 'VIDEO_NOT_READY',
      });
      expect(storage.signGet).not.toHaveBeenCalled();
      expect(storage.signHead).not.toHaveBeenCalled();
    },
  );

  it.each(['stream', 'download', 'thumbnail'] as const)(
    'uses only the ready artifact for %s GET and HEAD',
    async (kind) => {
      await service.resolve(userId, videoId, kind, 'GET', 'bytes=0-1');
      await service.resolve(
        userId,
        videoId,
        kind,
        'HEAD',
        'not-a-range,ignored',
      );
      const key =
        kind === 'thumbnail' ? ready().thumbnail_key : ready().playback_key;
      const options = {
        contentType: kind === 'thumbnail' ? 'image/jpeg' : 'video/mp4',
        filename: `Aula de vídeo.${kind === 'thumbnail' ? 'jpg' : 'mp4'}`,
      };
      expect(storage.signGet).toHaveBeenCalledWith(
        key,
        kind === 'download' ? 'attachment' : 'inline',
        options,
      );
      expect(storage.signHead).toHaveBeenCalledWith(key, {
        ...options,
        disposition: kind === 'download' ? 'attachment' : 'inline',
      });
    },
  );

  it.each([
    'bytes=0-0',
    'bytes=10-',
    'bytes=-10',
    'bytes=0-999999999999999999999999',
    'bytes=-0',
  ])(
    'delegates satisfiability of %s to storage without signing Range',
    async (range) => {
      await expect(
        service.resolve(userId, videoId, 'stream', 'GET', range),
      ).resolves.toHaveProperty('url');
      expect(storage.signGet.mock.calls[0]).toHaveLength(3);
    },
  );
  it.each([
    '',
    'items=0-1',
    'bytes=',
    'bytes=-',
    'bytes=3-2',
    'bytes=0-1,2-3',
    'bytes=+1-2',
    'bytes=1.5-2',
    'bytes= 0-1',
  ])(
    'rejects malformed or multiple GET Range %p before signing',
    async (range) => {
      await expect(
        service.resolve(userId, videoId, 'stream', 'GET', range),
      ).rejects.toMatchObject({ httpStatus: 400, errorCode: 'INVALID_RANGE' });
      expect(storage.signGet).not.toHaveBeenCalled();
    },
  );

  it('does not disclose readiness or range validity for a non-owner or missing resource', async () => {
    findOne.mockResolvedValue(null);
    await expect(
      service.resolve(userId, videoId, 'stream', 'GET', 'bad'),
    ).rejects.toMatchObject({ httpStatus: 404, errorCode: 'VIDEO_NOT_FOUND' });
    channels.findByUserId.mockResolvedValue(null);
    await expect(
      service.resolve(userId, videoId, 'download', 'HEAD'),
    ).rejects.toMatchObject({ httpStatus: 404, errorCode: 'VIDEO_NOT_FOUND' });
    expect(storage.signGet).not.toHaveBeenCalled();
    expect(storage.signHead).not.toHaveBeenCalled();
  });
  it.each([
    [undefined, videoId],
    [userId, undefined],
    [userId, 'invalid'],
  ])(
    'rejects absent/malformed identities without a broadened query',
    async (owner, id) => {
      await expect(
        service.resolve(owner as string, id as string, 'stream', 'GET'),
      ).rejects.toMatchObject({ httpStatus: 404 });
      expect(channels.findByUserId).not.toHaveBeenCalled();
      expect(database.getRepository).not.toHaveBeenCalled();
    },
  );
  it('fails closed on inconsistent ready output keys', async () => {
    findOne.mockResolvedValue({ ...ready(), playback_key: null });
    await expect(
      service.resolve(userId, videoId, 'stream', 'GET'),
    ).rejects.toMatchObject({
      httpStatus: 503,
      errorCode: 'STORAGE_UNAVAILABLE',
    });
    expect(storage.signGet).not.toHaveBeenCalled();
  });
  it('normalizes Unicode filenames, removes path/control/bidi/header syntax and keeps the normalized extension', async () => {
    findOne.mockResolvedValue({
      ...ready(),
      title: '../Cafe\u0301\r\n"/\\\u202e💻',
    });
    await service.resolve(userId, videoId, 'download', 'GET');
    const options = storage.signGet.mock.calls[0][2] as { filename: string };
    expect(options.filename).toContain('Café');
    expect(options.filename).toContain('💻');
    expect(options.filename).toMatch(/\.mp4$/);
    expect(options.filename).not.toMatch(/[\r\n"/\\\u202e]/u);
    expect(options.filename.startsWith('.')).toBe(false);
  });
  it('propagates sanitized signing failures and never returns a fallback or private metadata', async () => {
    storage.signGet.mockRejectedValue(new StorageOperationException());
    await expect(
      service.resolve(userId, videoId, 'download', 'GET'),
    ).rejects.toMatchObject({
      httpStatus: 503,
      errorCode: 'STORAGE_UNAVAILABLE',
    });
  });
});
