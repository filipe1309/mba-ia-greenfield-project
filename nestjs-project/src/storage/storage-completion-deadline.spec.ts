import { Test, type TestingModule } from '@nestjs/testing';
import {
  ListPartsCommand,
  CompleteMultipartUploadCommand,
  HeadObjectCommand,
} from '@aws-sdk/client-s3';
import storageConfig from '../config/storage.config';
import { StorageService, CompletionNotSentException } from './storage.service';
import {
  STORAGE_INTERNAL_CLIENT,
  STORAGE_PUBLIC_CLIENT,
  STORAGE_PRESIGN,
} from './storage.constants';

// Test authored before adding bounded completion I/O. NOT executed offline.
describe('StorageService completion deadlines', () => {
  let module: TestingModule;
  let service: StorageService;
  const internal = { send: jest.fn(), destroy: jest.fn() };
  beforeAll(async () => {
    module = await Test.createTestingModule({
      providers: [
        StorageService,
        { provide: storageConfig.KEY, useValue: { bucket: 'streamtube-test' } },
        { provide: STORAGE_INTERNAL_CLIENT, useValue: internal },
        { provide: STORAGE_PUBLIC_CLIENT, useValue: { destroy: jest.fn() } },
        { provide: STORAGE_PRESIGN, useValue: jest.fn() },
      ],
    }).compile();
    service = module.get(StorageService);
  });
  beforeEach(() => {
    internal.send.mockReset();
  });
  afterAll(async () => {
    await module.close();
  });
  it('should share one finite signal across every paginated ListParts request', async () => {
    internal.send
      .mockResolvedValueOnce({
        IsTruncated: true,
        NextPartNumberMarker: '1',
        Parts: [{ PartNumber: 1, Size: 67108864, ETag: 'a' }],
      })
      .mockResolvedValueOnce({
        IsTruncated: false,
        Parts: [{ PartNumber: 2, Size: 3, ETag: 'b' }],
      });
    expect(await service.listParts('key', 'remote', 1)).toHaveLength(2);
    const first = internal.send.mock.calls[0] as [
      ListPartsCommand,
      { abortSignal?: AbortSignal },
    ];
    const second = internal.send.mock.calls[1] as [
      ListPartsCommand,
      { abortSignal?: AbortSignal },
    ];
    expect(first[0]).toBeInstanceOf(ListPartsCommand);
    expect(first[1]?.abortSignal).toBeInstanceOf(AbortSignal);
    expect(second[1]?.abortSignal).toBe(first[1]?.abortSignal);
  });
  it('should bound both the complete request and its confirming HEAD', async () => {
    internal.send.mockImplementation(
      (command: unknown, options?: { abortSignal?: AbortSignal }) => {
        expect(options?.abortSignal).toBeInstanceOf(AbortSignal);
        if (command instanceof ListPartsCommand)
          return { Parts: [{ PartNumber: 1, Size: 3, ETag: 'a' }] };
        if (command instanceof CompleteMultipartUploadCommand)
          return { Bucket: 'streamtube-test', Key: 'key', ETag: 'object' };
        if (command instanceof HeadObjectCommand)
          return { ContentLength: 3, ETag: 'object' };
        throw new Error('Unexpected request');
      },
    );
    await service.completeMultipart('key', 'remote', 3, [
      { partNumber: 1, etag: 'a' },
    ]);
    await service.headObject('key');
  });
  it('should explicitly distinguish adapter listing failure before Complete is sent', async () => {
    internal.send.mockRejectedValueOnce(
      new Error('list failed with private URL'),
    );
    await expect(
      service.completeMultipart('key', 'remote', 3, [
        { partNumber: 1, etag: 'a' },
      ]),
    ).rejects.toBeInstanceOf(CompletionNotSentException);
    expect(
      internal.send.mock.calls.some(
        ([command]: [unknown]) =>
          command instanceof CompleteMultipartUploadCommand,
      ),
    ).toBe(false);
  });
  it('should refuse Complete if lease renewal fails during the adapter second listing', async () => {
    const lease = new AbortController();
    internal.send.mockImplementationOnce(() => {
      lease.abort();
      return { Parts: [{ PartNumber: 1, Size: 3, ETag: 'a' }] };
    });
    await expect(
      service.completeMultipart(
        'key',
        'remote',
        3,
        [{ partNumber: 1, etag: 'a' }],
        lease.signal,
      ),
    ).rejects.toBeInstanceOf(CompletionNotSentException);
    expect(internal.send).toHaveBeenCalledTimes(1);
  });
  it('should distinguish changed parts as not-sent but never label a send rejection as not-sent', async () => {
    internal.send.mockResolvedValueOnce({
      Parts: [{ PartNumber: 1, Size: 3, ETag: 'changed' }],
    });
    await expect(
      service.completeMultipart('key', 'remote', 3, [
        { partNumber: 1, etag: 'a' },
      ]),
    ).rejects.toMatchObject({ manifestConflict: true });
    internal.send
      .mockResolvedValueOnce({ Parts: [{ PartNumber: 1, Size: 3, ETag: 'a' }] })
      .mockRejectedValueOnce(new Error('ambiguous remote send'));
    try {
      await service.completeMultipart('key', 'remote', 3, [
        { partNumber: 1, etag: 'a' },
      ]);
      throw new Error('Expected rejection');
    } catch (error) {
      expect(error).not.toBeInstanceOf(CompletionNotSentException);
      expect(error).toMatchObject({ errorCode: 'STORAGE_UNAVAILABLE' });
    }
  });
});
