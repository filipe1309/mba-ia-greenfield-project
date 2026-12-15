import { Test } from '@nestjs/testing';
import { Readable } from 'node:stream';
import { HeadBucketCommand, CreateBucketCommand } from '@aws-sdk/client-s3';
import { LeanMediaIo } from './lean-media-io';
import { StorageService } from '../storage/storage.service';
import { STORAGE_INTERNAL_CLIENT } from '../storage/storage.constants';
import storageConfig from '../config/storage.config';

// Supplemental offline boundary tests. No filesystem/network/runtime work.
describe('LeanMediaIo storage boundaries', () => {
  async function setup() {
    const client = {
      send: jest.fn<Promise<unknown>, [unknown]>(),
      destroy: jest.fn(),
    };
    const module = await Test.createTestingModule({
      providers: [
        LeanMediaIo,
        { provide: StorageService, useValue: { headObject: jest.fn() } },
        { provide: STORAGE_INTERNAL_CLIENT, useValue: client },
        { provide: storageConfig.KEY, useValue: { bucket: 'private' } },
      ],
    }).compile();
    return { module, io: module.get(LeanMediaIo), client };
  }
  it('should leave an existing bucket and policy untouched', async () => {
    const h = await setup();
    try {
      h.client.send.mockResolvedValue({});
      await h.io.prepareStorage();
      expect(h.client.send).toHaveBeenCalledTimes(1);
      expect(h.client.send.mock.calls[0][0]).toBeInstanceOf(HeadBucketCommand);
    } finally {
      await h.module.close();
    }
  });
  it('should create only a positively absent private bucket', async () => {
    const h = await setup();
    try {
      h.client.send
        .mockRejectedValueOnce(
          Object.assign(new Error('absent'), { name: 'NotFound' }),
        )
        .mockResolvedValueOnce({});
      await h.io.prepareStorage();
      const command = h.client.send.mock.calls[1][0];
      expect(command).toBeInstanceOf(CreateBucketCommand);
      if (!(command instanceof CreateBucketCommand))
        throw new Error('Expected private bucket creation');
      expect(command.input).toEqual({ Bucket: 'private' });
    } finally {
      await h.module.close();
    }
  });
  it('should not create or rewrite a bucket after access denial', async () => {
    const h = await setup();
    try {
      h.client.send.mockRejectedValueOnce(
        Object.assign(new Error('denied'), { name: 'AccessDenied' }),
      );
      await expect(h.io.prepareStorage()).rejects.toThrow('denied');
      expect(h.client.send).toHaveBeenCalledTimes(1);
    } finally {
      await h.module.close();
    }
  });
  it('should destroy and join a mismatched original body without opening a local file', async () => {
    const h = await setup();
    try {
      const body = Readable.from([Buffer.from('abc')]);
      h.client.send.mockResolvedValueOnce({
        Body: body,
        ContentLength: 4,
        ETag: 'etag',
      });
      await expect(
        h.io.download(
          {
            version: 1,
            videoId: 'video',
            outboxId: 'outbox',
            generation: 1,
            originalKey: 'key',
          },
          {
            cwd: '/nonexistent/never-opened',
            inputBytes: 3,
            outputBytes: 100n,
            etag: 'etag',
            sessionId: 'session',
          },
          new AbortController().signal,
        ),
      ).rejects.toThrow('Original identity changed');
      expect(body.destroyed).toBe(true);
      expect(body.closed).toBe(true);
    } finally {
      await h.module.close();
    }
  });
});
