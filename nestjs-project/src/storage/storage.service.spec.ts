import { Test, type TestingModule } from '@nestjs/testing';
import type { ConfigType } from '@nestjs/config';
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  HeadObjectCommand,
  ListMultipartUploadsCommand,
  ListPartsCommand,
  UploadPartCommand,
} from '@aws-sdk/client-s3';
import storageConfig from '../config/storage.config';
import { StorageService } from './storage.service';
import {
  STORAGE_INTERNAL_CLIENT,
  STORAGE_PUBLIC_CLIENT,
  STORAGE_PRESIGN,
} from './storage.constants';

describe('StorageService', () => {
  let module: TestingModule;
  let service: StorageService;
  const internal = {
    send: jest.fn<Promise<unknown>, [unknown]>(),
    destroy: jest.fn(),
  };
  const publicClient = {
    send: jest.fn<Promise<unknown>, [unknown]>(),
    destroy: jest.fn(),
  };
  const presign = jest.fn<Promise<string>, [unknown, unknown, unknown]>();
  const config: ConfigType<typeof storageConfig> = {
    internalEndpoint: 'http://minio:9000',
    publicEndpoint: 'http://localhost:9000',
    region: 'us-east-1',
    bucket: 'streamtube-test',
    accessKey: 'phase03-test-access',
    secretKey: 'phase03-test-secret',
    corsOrigins: ['http://localhost:3000'],
    forcePathStyle: true,
  };
  const key = 'si0341/unit/original';
  const uploadId = 'opaque-upload';
  const md5 = '1B2M2Y8AsgTpgAmY7PhCfg==';
  beforeEach(async () => {
    jest.clearAllMocks();
    module = await Test.createTestingModule({
      providers: [
        StorageService,
        { provide: storageConfig.KEY, useValue: config },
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

  it('creates internally with server identity metadata and never sends payload bytes', async () => {
    internal.send.mockResolvedValue({ UploadId: uploadId });
    expect(await service.createMultipart(key, { generation: '1' })).toBe(
      uploadId,
    );
    const command = internal.send.mock
      .calls[0][0] as CreateMultipartUploadCommand;
    expect(command).toBeInstanceOf(CreateMultipartUploadCommand);
    expect(command.input).toEqual({
      Bucket: config.bucket,
      Key: key,
      Metadata: { generation: '1' },
    });
    expect(publicClient.send).not.toHaveBeenCalled();
  });

  it('discovers exact-key uploads across both opaque pagination markers', async () => {
    internal.send
      .mockResolvedValueOnce({
        Uploads: [
          { Key: key, UploadId: 'one' },
          { Key: key + '/other', UploadId: 'sibling' },
        ],
        IsTruncated: true,
        NextKeyMarker: key,
        NextUploadIdMarker: 'one',
      })
      .mockResolvedValueOnce({
        Uploads: [{ Key: key, UploadId: 'two' }],
        IsTruncated: false,
      });
    expect(await service.listMultipartForKey(key, 1)).toEqual(['one', 'two']);
    const command = internal.send.mock
      .calls[1][0] as ListMultipartUploadsCommand;
    expect(command.input).toMatchObject({
      Prefix: key,
      KeyMarker: key,
      UploadIdMarker: 'one',
      MaxUploads: 1,
    });
  });

  it('fails closed on repeated multipart discovery markers instead of claiming absence', async () => {
    internal.send.mockResolvedValue({
      Uploads: [],
      IsTruncated: true,
      NextKeyMarker: key,
      NextUploadIdMarker: 'same',
    });
    await expect(service.listMultipartForKey(key)).rejects.toMatchObject({
      errorCode: 'STORAGE_UNAVAILABLE',
    });
    expect(internal.send.mock.calls.length).toBeLessThanOrEqual(2);
  });

  it('accepts the pinned MinIO upload-only marker only for a verified exact-key page', async () => {
    internal.send
      .mockResolvedValueOnce({
        Uploads: [{ Key: key, UploadId: 'one' }],
        IsTruncated: true,
        NextUploadIdMarker: 'one',
      })
      .mockResolvedValueOnce({ Uploads: [{ Key: key, UploadId: 'two' }] });
    expect(await service.listMultipartForKey(key, 1)).toEqual(['one', 'two']);
    expect(
      (internal.send.mock.calls[1][0] as ListMultipartUploadsCommand).input,
    ).toMatchObject({ KeyMarker: key, UploadIdMarker: 'one' });
  });

  it.each([
    { uploads: [] },
    { uploads: [{ Key: `${key}/sibling`, UploadId: 'one' }] },
    { uploads: [{ Key: key, UploadId: 'not-the-marker' }] },
  ])(
    'never infers a missing key marker from an unverifiable page %#',
    async ({ uploads }) => {
      internal.send.mockResolvedValue({
        Uploads: uploads,
        IsTruncated: true,
        NextUploadIdMarker: 'one',
      });
      await expect(service.listMultipartForKey(key, 1)).rejects.toMatchObject({
        errorCode: 'STORAGE_UNAVAILABLE',
      });
      expect(internal.send).toHaveBeenCalledTimes(1);
    },
  );

  it('signs only the public client with mandatory ContentMD5/signableHeaders and PUT900s', async () => {
    presign.mockResolvedValue('signed');
    expect(
      await service.signPart(key, uploadId, 150, md5, 10_000_000_000),
    ).toBe('signed');
    const [client, command, options] = presign.mock.calls[0] as [
      unknown,
      UploadPartCommand,
      unknown,
    ];
    expect(client).toBe(publicClient);
    expect(command.input).toEqual({
      Bucket: config.bucket,
      Key: key,
      UploadId: uploadId,
      PartNumber: 150,
      ContentMD5: md5,
    });
    expect(options).toEqual({
      expiresIn: 900,
      signableHeaders: new Set(['content-md5']),
    });
    expect(internal.send).not.toHaveBeenCalled();
  });

  it.each(['', 'bad', 'AAAAAAAAAAAAAAAAAAAAAB==', '1B2M2Y8AsgTpgAmY7PhCfg='])(
    'rejects noncanonical MD5 %s before signing',
    async (value) => {
      await expect(
        service.signPart(key, uploadId, 1, value, 1),
      ).rejects.toMatchObject({ errorCode: 'UPLOAD_PARTS_INVALID' });
      expect(presign).not.toHaveBeenCalled();
    },
  );

  it.each([0, -1, 1.5, 10_000_000_001, Number.NaN])(
    'rejects invalid declared bytes %s before SDK calls',
    async (bytes) => {
      await expect(
        service.signPart(key, uploadId, 1, md5, bytes),
      ).rejects.toMatchObject({ errorCode: 'UPLOAD_PARTS_INVALID' });
      expect(presign).not.toHaveBeenCalled();
    },
  );

  it.each([0, 151, 1.5])(
    'rejects part outside exact 150-part geometry: %s',
    async (part) => {
      await expect(
        service.signPart(key, uploadId, part, md5, 10_000_000_000),
      ).rejects.toMatchObject({ errorCode: 'UPLOAD_PARTS_INVALID' });
      expect(presign).not.toHaveBeenCalled();
    },
  );

  it('follows all ListParts pages using storage markers without treating ETags as hashes', async () => {
    internal.send
      .mockResolvedValueOnce({
        Parts: [{ PartNumber: 1, Size: 67108864, ETag: 'opaque-1' }],
        IsTruncated: true,
        NextPartNumberMarker: '1',
      })
      .mockResolvedValueOnce({
        Parts: [{ PartNumber: 2, Size: 3, ETag: 'opaque-2' }],
        IsTruncated: false,
      });
    expect(await service.listParts(key, uploadId, 1)).toEqual([
      { partNumber: 1, size: 67108864, etag: 'opaque-1' },
      { partNumber: 2, size: 3, etag: 'opaque-2' },
    ]);
    const commands = internal.send.mock.calls.map(
      ([command]) => command as ListPartsCommand,
    );
    expect(commands[0].input).toEqual({
      Bucket: config.bucket,
      Key: key,
      UploadId: uploadId,
      MaxParts: 1,
    });
    expect(commands[1].input.PartNumberMarker).toBe('1');
  });

  it.each([undefined, '0', 'same'])(
    'fails closed on non-progressing pagination marker %s',
    async (marker) => {
      internal.send.mockResolvedValue({
        Parts: [],
        IsTruncated: true,
        NextPartNumberMarker: marker,
      });
      await expect(service.listParts(key, uploadId)).rejects.toMatchObject({
        errorCode: 'STORAGE_UNAVAILABLE',
      });
      expect(internal.send.mock.calls.length).toBeLessThanOrEqual(2);
    },
  );

  it('completes only a frozen ordered exact manifest matching all storage pages', async () => {
    internal.send
      .mockResolvedValueOnce({
        Parts: [
          { PartNumber: 1, Size: 67108864, ETag: 'one' },
          { PartNumber: 2, Size: 3, ETag: 'two' },
        ],
        IsTruncated: false,
      })
      .mockResolvedValueOnce({
        Key: key,
        Bucket: config.bucket,
        ETag: 'opaque-final',
      });
    const parts = Object.freeze([
      { partNumber: 1, etag: 'one' },
      { partNumber: 2, etag: 'two' },
    ]);
    expect(
      await service.completeMultipart(key, uploadId, 67108867, parts),
    ).toEqual({ etag: 'opaque-final' });
    const command = internal.send.mock
      .calls[1][0] as CompleteMultipartUploadCommand;
    expect(command.input.MultipartUpload?.Parts).toEqual([
      { PartNumber: 1, ETag: 'one' },
      { PartNumber: 2, ETag: 'two' },
    ]);
  });

  it.each(
    [
      [{ PartNumber: 1, Size: 2, ETag: 'one' }],
      [{ PartNumber: 2, Size: 3, ETag: 'one' }],
      [{ PartNumber: 1, Size: 3, ETag: 'wrong' }],
      [
        { PartNumber: 1, Size: 3, ETag: 'one' },
        { PartNumber: 2, Size: 1, ETag: 'extra' },
      ],
      [
        { PartNumber: 1, Size: 3, ETag: 'one' },
        { PartNumber: 1, Size: 3, ETag: 'one' },
      ],
    ].map((stored) => [stored]),
  )(
    'rejects incorrect storage geometry/identity %# before complete',
    async (stored) => {
      internal.send.mockResolvedValue({ Parts: stored, IsTruncated: false });
      await expect(
        service.completeMultipart(key, uploadId, 3, [
          { partNumber: 1, etag: 'one' },
        ]),
      ).rejects.toMatchObject({ errorCode: 'UPLOAD_PARTS_INVALID' });
      expect(
        internal.send.mock.calls.some(
          ([command]) => command instanceof CompleteMultipartUploadCommand,
        ),
      ).toBe(false);
    },
  );

  it('does not reorder, replace or accept duplicate caller manifest', async () => {
    for (const parts of [
      [
        { partNumber: 2, etag: 'two' },
        { partNumber: 1, etag: 'one' },
      ],
      [
        { partNumber: 1, etag: 'one' },
        { partNumber: 1, etag: 'one' },
      ],
    ]) {
      await expect(
        service.completeMultipart(key, uploadId, 67108867, parts),
      ).rejects.toMatchObject({ errorCode: 'UPLOAD_PARTS_INVALID' });
    }
    expect(internal.send).not.toHaveBeenCalled();
  });

  it('sanitizes ambiguous HTTP200 complete errors and never reports success', async () => {
    internal.send
      .mockResolvedValueOnce({
        Parts: [{ PartNumber: 1, Size: 3, ETag: 'one' }],
      })
      .mockRejectedValueOnce(
        Object.assign(new Error('secret URL?X-Amz-Signature=secret'), {
          name: 'InternalError',
          $metadata: { httpStatusCode: 200 },
        }),
      );
    await expect(
      service.completeMultipart(key, uploadId, 3, [
        { partNumber: 1, etag: 'one' },
      ]),
    ).rejects.toMatchObject({
      errorCode: 'STORAGE_UNAVAILABLE',
      message: 'Storage operation is temporarily unavailable',
    });
  });

  it('rejects an empty/incorrect completion ACK without inferring success', async () => {
    internal.send
      .mockResolvedValueOnce({
        Parts: [{ PartNumber: 1, Size: 3, ETag: 'one' }],
      })
      .mockResolvedValueOnce({
        Bucket: config.bucket,
        Key: 'different',
        ETag: 'opaque',
      });
    await expect(
      service.completeMultipart(key, uploadId, 3, [
        { partNumber: 1, etag: 'one' },
      ]),
    ).rejects.toMatchObject({ errorCode: 'STORAGE_UNAVAILABLE' });
  });

  it('sanitizes presigner rejection without leaking cause, request or credentials', async () => {
    presign.mockRejectedValue(
      Object.assign(new Error('phase03-test-secret X-Amz-Signature=private'), {
        request: { headers: { authorization: 'private' } },
      }),
    );
    try {
      await service.signHead(key);
      throw new Error('Expected signing failure');
    } catch (error) {
      expect(error).toMatchObject({ errorCode: 'STORAGE_UNAVAILABLE' });
      expect(JSON.stringify(error)).not.toMatch(
        /phase03-test-secret|X-Amz-Signature|authorization|private/,
      );
    }
  });

  it('HEAD returns only identity/size/metadata, sanitizing SDK not-found errors', async () => {
    internal.send.mockResolvedValue({
      ContentLength: 3,
      ETag: 'opaque',
      Metadata: { generation: '1' },
      $metadata: { requestId: 'private' },
    });
    expect(await service.headObject(key)).toEqual({
      key,
      size: 3,
      etag: 'opaque',
      metadata: { generation: '1' },
    });
    expect(internal.send.mock.calls[0][0]).toBeInstanceOf(HeadObjectCommand);
    internal.send.mockRejectedValue(
      Object.assign(new Error('secret'), {
        name: 'NotFound',
        $metadata: { httpStatusCode: 404 },
      }),
    );
    await expect(service.headObject(key)).rejects.toMatchObject({
      errorCode: 'STORAGE_OBJECT_NOT_FOUND',
    });
  });

  it('abort is idempotent only on NoSuchUpload and does not claim quiescence', async () => {
    internal.send.mockResolvedValue({});
    await expect(
      service.abortMultipart(key, uploadId),
    ).resolves.toBeUndefined();
    expect(internal.send.mock.calls[0][0]).toBeInstanceOf(
      AbortMultipartUploadCommand,
    );
    internal.send.mockRejectedValue(
      Object.assign(new Error('private'), { name: 'NoSuchUpload' }),
    );
    await expect(
      service.abortMultipart(key, uploadId),
    ).resolves.toBeUndefined();
    internal.send.mockRejectedValue(new Error('credentials and signed URL'));
    await expect(service.abortMultipart(key, uploadId)).rejects.toMatchObject({
      errorCode: 'STORAGE_UNAVAILABLE',
    });
  });

  it('signs independent GET and HEAD commands for300s without internal I/O', async () => {
    presign.mockResolvedValue('signed');
    await service.signGet(key, 'attachment');
    await service.signHead(key);
    expect(
      presign.mock.calls.map(
        ([, command]) => (command as object).constructor.name,
      ),
    ).toEqual(['GetObjectCommand', 'HeadObjectCommand']);
    expect(presign.mock.calls[0][2]).toEqual({ expiresIn: 300 });
    expect(presign.mock.calls[1][2]).toEqual({ expiresIn: 300 });
    expect(internal.send).not.toHaveBeenCalled();
  });

  it('destroys both configured SDK clients on module close', async () => {
    await module.close();
    expect(internal.destroy).toHaveBeenCalled();
    expect(publicClient.destroy).toHaveBeenCalled();
  });
});
