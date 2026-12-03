import { Test, type TestingModule } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { stat, statfs } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import {
  DeleteObjectCommand,
  GetBucketPolicyCommand,
  ListMultipartUploadsCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import storageConfig from '../config/storage.config';
import { PHASE03_DEFAULTS } from '../config/phase03.constants';
import { createTestDataSource } from '../test/create-test-data-source';
import { FilesystemCapacityService } from '../processing/filesystem-capacity.service';
import { ResourceAdmissionService } from '../processing/resource-admission.service';
import {
  RESOURCE_TARGETS,
  type ResourceTarget,
  type ReservationClaim,
} from '../processing/resource-admission.types';
import { StorageModule } from './storage.module';
import { StorageService } from './storage.service';
import { STORAGE_INTERNAL_CLIENT } from './storage.constants';
import {
  publicRequest as trackedPublicRequest,
  StorageTestWriters,
} from './storage-test-writers';

describe('StorageService (real MinIO integration)', () => {
  let module: TestingModule;
  let admissionModule: TestingModule;
  let db: DataSource;
  let service: StorageService;
  let admission: ResourceAdmissionService;
  let sdk: S3Client;
  let claims: ReservationClaim[] = [];
  const owned = new Map<string, string>();
  const prefix = `si0341/${randomUUID()}/`;
  const bucket = 'streamtube-test';
  let writers = new StorageTestWriters();
  let retainedClaims = false;

  async function publicRequest(
    url: string,
    method: string,
    body?: Buffer,
    headers: Record<string, string> = {},
  ) {
    return await trackedPublicRequest(writers, url, method, body, headers);
  }

  beforeAll(async () => {
    // Metadata-only preflight on all REAL configured mounts; no mkdir/fixture I/O.
    const paths = ['storage', 'scratch', 'fixtures', 'vm'].map((name) => ({
      name,
      path: process.env[`SI0341_${name.toUpperCase()}_PATH`],
    }));
    if (paths.some((entry) => !entry.path))
      throw new Error('SI0341 explicit capacity paths required');
    const targets: ResourceTarget[] = [];
    const groups = new Map<string, bigint>();
    for (const entry of paths) {
      const path = entry.path!;
      const identity = await stat(path, { bigint: true });
      const filesystem = await statfs(path, { bigint: true });
      const device = identity.dev.toString();
      const available = filesystem.bavail * filesystem.bsize;
      groups.set(
        device,
        groups.has(device) && groups.get(device)! < available
          ? groups.get(device)!
          : available,
      );
      targets.push({
        name: entry.name,
        path,
        deviceGroup: `si0341-device-${device}`,
        expectedDevice: device,
        expectedUid: 1000,
        budget: entry.name === 'vm' ? 'vm' : 'host',
        initialAvailableBytes: available,
        otherGrowthBytes: entry.name === 'vm' ? 1024n ** 3n : 4n * 1024n ** 3n,
      });
    }
    for (const target of targets)
      target.initialAvailableBytes = groups.get(target.expectedDevice)!;
    db = await createTestDataSource([], { synchronize: false }).initialize();
    admissionModule = await Test.createTestingModule({
      providers: [
        ResourceAdmissionService,
        FilesystemCapacityService,
        { provide: DataSource, useValue: db },
        { provide: RESOURCE_TARGETS, useValue: targets },
      ],
    }).compile();
    admission = admissionModule.get(ResourceAdmissionService);
    module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, load: [storageConfig] }),
        StorageModule,
      ],
    }).compile();
    service = module.get(StorageService);
    const config = storageConfig();
    if (
      config.bucket !== bucket ||
      config.internalEndpoint !== 'http://minio:9000' ||
      config.publicEndpoint !== 'http://localhost:9000'
    )
      throw new Error('Unsafe storage test configuration');
    sdk = new S3Client({
      endpoint: config.internalEndpoint,
      region: config.region,
      forcePathStyle: true,
      credentials: {
        accessKeyId: config.accessKey,
        secretAccessKey: config.secretKey,
      },
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
      maxAttempts: 1,
    });
  });

  beforeEach(async () => {
    if (retainedClaims)
      throw new Error('SI0341 retained claims block further I/O');
    writers = new StorageTestWriters();
    // Reserve coexisting multipart/original + client buffer/read + metadata,
    // and an independent VM envelope. Covers all three aliased host paths once.
    const size = BigInt(PHASE03_DEFAULTS.partSizeBytes + 3);
    claims = [
      await admission.reserveFixture('fixtures', 4n * size + 8n * 1024n ** 2n),
    ];
    claims.push(
      await admission.reserveFixture('vm', 2n * size + 8n * 1024n ** 2n),
    );
    for (let index = 0; index < claims.length; index++)
      claims[index] = await admission.markExternalWriter(claims[index]);
  });

  afterEach(async () => {
    if (retainedClaims)
      throw new Error(
        'SI0341 unresolved claims retained; cleanup is not retryable by later tests',
      );
    const deadline = Date.now() + 3000;
    await writers
      .reconcile(
        async () => {
          // Closure registry drains first even after a failed assertion/abort. Only
          // this run's objects are reconciled; any failed proof retains the claims.
          for (const [key, uploadId] of owned) {
            await service.abortMultipart(key, uploadId);
            await expect(
              service.listParts(key, uploadId),
            ).rejects.toMatchObject({
              errorCode: 'STORAGE_UPLOAD_NOT_FOUND',
            });
            await sdk.send(
              new DeleteObjectCommand({ Bucket: bucket, Key: key }),
            );
            await expect(service.headObject(key)).rejects.toMatchObject({
              errorCode: 'STORAGE_OBJECT_NOT_FOUND',
            });
          }
          const uploads = await sdk.send(
            new ListMultipartUploadsCommand({ Bucket: bucket, Prefix: prefix }),
          );
          expect(uploads.Uploads ?? []).toEqual([]);
          owned.clear();
        },
        async (proof) => {
          for (const claim of claims) {
            const [clock] = await db.query<{ now: Date }[]>(
              'SELECT clock_timestamp() AS now',
            );
            if (Date.now() >= deadline)
              throw new Error('SI0341 release deadline');
            await admission.release(claim, {
              reservation: { ...claim },
              observedAt: clock.now,
              ...proof,
            });
            const [row] = await db.query<{ writer_state: string }[]>(
              'SELECT writer_state FROM video_resource_reservations WHERE id=$1',
              [claim.id],
            );
            expect(row.writer_state).toBe('released');
            await db.query(
              "DELETE FROM video_resource_reservations WHERE id=$1 AND writer_state='released'",
              [claim.id],
            );
          }
          claims = [];
        },
        deadline,
      )
      .catch(() => {
        retainedClaims = true;
        // IDs/fences only: never expose URLs, keys, SDK errors or credentials.
        throw new Error(
          `Retained SI0341 claims: ${claims.map(({ id, fence }) => `${id}@${fence}`).join(',')}`,
        );
      });
  });

  afterAll(async () => {
    sdk?.destroy();
    await module?.close();
    await admissionModule?.close();
    if (db?.isInitialized) await db.destroy();
  });

  async function create(size = 3) {
    const key = prefix + randomUUID();
    const uploadId = await service.createMultipart(key, {
      generation: '1',
      'declared-size': String(size),
    });
    owned.set(key, uploadId);
    return { key, uploadId };
  }

  it('uses actual3.1180 MD5 signed PUT: missing/tampered header and corrupted bytes never produce valid parts', async () => {
    const { key, uploadId } = await create();
    const data = Buffer.from('abc'); // admitted before allocation or upload
    const md5 = createHash('md5').update(data).digest('base64');
    const url = await service.signPart(key, uploadId, 1, md5, 3);
    const parsed = new URL(url);
    expect(parsed.origin).toBe('http://localhost:9000');
    expect(
      parsed.searchParams.get('X-Amz-SignedHeaders')?.split(';'),
    ).toContain('content-md5');
    expect(parsed.searchParams.get('X-Amz-Expires')).toBe('900');
    for (const [body, headers] of [
      [data, {}],
      [
        data,
        { 'content-md5': createHash('md5').update('wrong').digest('base64') },
      ],
      [Buffer.from('abd'), { 'content-md5': md5 }],
    ] as const) {
      expect(
        (await publicRequest(url, 'PUT', body, headers)).status,
      ).toBeGreaterThanOrEqual(400);
      expect(await service.listParts(key, uploadId)).toEqual([]);
    }
    expect(
      (await publicRequest(url, 'PUT', data, { 'content-md5': md5 })).status,
    ).toBe(200);
    expect(await service.listParts(key, uploadId)).toHaveLength(1);
  }, 60000);

  it('uploads exact64MiB+3 geometry, traverses TWO real pages, completes and confirms HEAD/private GET/HEAD/CORS', async () => {
    const size = PHASE03_DEFAULTS.partSizeBytes + 3;
    const { key, uploadId } = await create(size);
    const first = Buffer.alloc(PHASE03_DEFAULTS.partSizeBytes, 97);
    const last = Buffer.from('end');
    for (const [index, data] of [first, last].entries()) {
      const md5 = createHash('md5').update(data).digest('base64');
      const url = await service.signPart(key, uploadId, index + 1, md5, size);
      expect(
        (await publicRequest(url, 'PUT', data, { 'content-md5': md5 })).status,
      ).toBe(200);
    }
    const parts = await service.listParts(key, uploadId, 1); // MaxParts=1 forces actual two HTTP pages
    expect(parts.map(({ partNumber, size }) => ({ partNumber, size }))).toEqual(
      [
        { partNumber: 1, size: 67108864 },
        { partNumber: 2, size: 3 },
      ],
    );
    await service.completeMultipart(key, uploadId, size, parts);
    expect(await service.headObject(key)).toMatchObject({
      key,
      size,
      metadata: { generation: '1', 'declared-size': String(size) },
    });
    const get = await service.signGet(key, 'attachment');
    const head = await service.signHead(key);
    expect(new URL(get).origin).toBe('http://localhost:9000');
    expect(new URL(head).searchParams.get('X-Amz-Expires')).toBe('300');
    expect(get).not.toBe(head);
    const read = await publicRequest(get, 'GET', undefined, {
      origin: 'http://localhost:3000',
    });
    expect(read.status).toBe(200);
    expect(read.bytes).toBe(size);
    expect(read.hash).toBe(
      createHash('sha256').update(first).update(last).digest('hex'),
    );
    expect(read.headers['content-disposition']).toBe('attachment');
    expect(read.headers['access-control-allow-origin']).toBe(
      'http://localhost:3000',
    );
    expect(
      String(read.headers['access-control-expose-headers']).toLowerCase(),
    ).toContain('etag');
    for (const header of [
      'content-range',
      'accept-ranges',
      'content-length',
      'content-disposition',
    ]) {
      expect(
        String(read.headers['access-control-expose-headers']).toLowerCase(),
      ).toContain(header);
    }
    expect((await publicRequest(head, 'HEAD')).headers['content-length']).toBe(
      String(size),
    );
    expect((await publicRequest(get, 'HEAD')).status).toBe(403);
    expect((await publicRequest(head, 'GET')).status).toBe(403);
    expect(
      (await publicRequest(`http://localhost:9000/${bucket}/${key}`, 'GET'))
        .status,
    ).toBe(403);
    const denied = await publicRequest(head, 'HEAD', undefined, {
      origin: 'https://denied.invalid',
    });
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
    const cors = await publicRequest(
      `http://localhost:9000/${bucket}/${key}`,
      'OPTIONS',
      undefined,
      {
        origin: 'http://localhost:3000',
        'access-control-request-method': 'PUT',
        'access-control-request-headers': 'content-md5,content-type,range',
      },
    );
    expect(cors.status).toBe(204);
    expect(cors.headers['access-control-allow-origin']).toBe(
      'http://localhost:3000',
    );
    expect(
      String(cors.headers['access-control-allow-headers']).toLowerCase(),
    ).toContain('content-md5');
    expect(
      String(cors.headers['access-control-allow-headers']).toLowerCase(),
    ).toContain('range');
    await expect(
      sdk.send(new GetBucketPolicyCommand({ Bucket: bucket })),
    ).rejects.toMatchObject({ name: 'NoSuchBucketPolicy' });
  }, 90000);

  it('rejects a real uploaded wrong geometry before complete without changing approved64MiB constants', async () => {
    const { key, uploadId } = await create(4);
    // Deliberately creates an INVALID3-byte part
    // against declared4; adapter validation must reject, not fake small geometry.
    const data = Buffer.from('abc');
    const md5 = createHash('md5').update(data).digest('base64');
    const url = await service.signPart(key, uploadId, 1, md5, 4);
    expect(
      (await publicRequest(url, 'PUT', data, { 'content-md5': md5 })).status,
    ).toBe(200);
    const parts = await service.listParts(key, uploadId);
    await expect(
      service.completeMultipart(key, uploadId, 4, parts),
    ).rejects.toMatchObject({ errorCode: 'UPLOAD_PARTS_INVALID' });
    await expect(service.headObject(key)).rejects.toMatchObject({
      errorCode: 'STORAGE_OBJECT_NOT_FOUND',
    });
  });

  it('aborts an active owned multipart, confirms list absence, and repeats abort safely', async () => {
    const { key, uploadId } = await create();
    const data = Buffer.from('abc');
    const url = await service.signPart(
      key,
      uploadId,
      1,
      createHash('md5').update(data).digest('base64'),
      3,
    );
    // Start a genuine PUT, then abort; await the writer BEFORE cleanup proof.
    const writer = publicRequest(url, 'PUT', data, {
      'content-md5': createHash('md5').update(data).digest('base64'),
    }).then(
      (result) => ({ result, error: undefined }),
      () => ({
        result: undefined,
        error: new Error('Public storage concurrent PUT failed'),
      }),
    );
    try {
      await service.abortMultipart(key, uploadId);
    } finally {
      await writers.drain(Date.now() + 30000);
    }
    const outcome = await writer;
    if (outcome.error) throw outcome.error;
    const result = outcome.result;
    expect([200, 404]).toContain(result.status);
    await service.abortMultipart(key, uploadId);
    await expect(service.listParts(key, uploadId)).rejects.toMatchObject({
      errorCode: 'STORAGE_UPLOAD_NOT_FOUND',
    });
  }, 60000);

  it('actual SDK3.1180 deserializes embedded Error under HTTP200 complete and adapter sanitizes it', async () => {
    // Transport fault injection only: real installed SDK serializer/deserializer,
    // no MinIO fault switches/global policy changes or invented SDK exception.
    const faultClient = new S3Client({
      endpoint: 'http://minio:9000',
      region: 'us-east-1',
      forcePathStyle: true,
      credentials: {
        accessKeyId: 'phase03-test-access',
        secretAccessKey: 'phase03-test-secret',
      },
      maxAttempts: 1,
      requestHandler: {
        handle: (req: { method: string }) =>
          Promise.resolve({
            response: {
              statusCode: 200,
              headers: { 'content-type': 'application/xml' },
              body: Buffer.from(
                req.method === 'GET'
                  ? '<ListPartsResult><IsTruncated>false</IsTruncated><Part><PartNumber>1</PartNumber><Size>3</Size><ETag>opaque</ETag></Part></ListPartsResult>'
                  : '<Error><Code>InternalError</Code><Message>private signed URL and credentials</Message></Error>',
              ),
            },
          }),
      },
    });
    const faultModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, load: [storageConfig] }),
        StorageModule,
      ],
    })
      .overrideProvider(STORAGE_INTERNAL_CLIENT)
      .useValue(faultClient)
      .compile();
    try {
      await expect(
        faultModule
          .get(StorageService)
          .completeMultipart(prefix + 'fault-only', 'fault-only', 3, [
            { partNumber: 1, etag: 'opaque' },
          ]),
      ).rejects.toMatchObject({
        errorCode: 'STORAGE_UNAVAILABLE',
        message: 'Storage operation is temporarily unavailable',
      });
    } finally {
      await faultModule.close();
    }
  });

  it('retains real admission claims when abort cleanup fails; only later successful owned cleanup may release', async () => {
    const { key, uploadId } = await create();
    const data = Buffer.from('abc');
    const md5 = createHash('md5').update(data).digest('base64');
    const url = await service.signPart(key, uploadId, 1, md5, 3);
    expect(
      (await publicRequest(url, 'PUT', data, { 'content-md5': md5 })).status,
    ).toBe(200);
    const release = jest.fn(() => Promise.resolve());
    await expect(
      writers.reconcile(
        () => Promise.reject(new Error('injected abort transport failure')),
        release,
        Date.now() + 1000,
      ),
    ).rejects.toThrow('Retained storage claims: cleanup failed');
    expect(release).not.toHaveBeenCalled();
    for (const claim of claims) {
      const [row] = await db.query<{ writer_state: string }[]>(
        'SELECT writer_state FROM video_resource_reservations WHERE id=$1',
        [claim.id],
      );
      expect(row.writer_state).toBe('unresolved');
    }
    expect(await service.listParts(key, uploadId)).toHaveLength(1);
    // afterEach performs REAL abort/list/delete/head and releases only after it.
  });
});
