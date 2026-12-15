import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ThrottlerStorage, ThrottlerStorageService } from '@nestjs/throttler';
import { createHash, randomUUID } from 'node:crypto';
import request, { type Response } from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { DomainExceptionFilter } from '../src/common/filters/domain-exception.filter';
import { ValidationExceptionFilter } from '../src/common/filters/validation-exception.filter';
import { cleanAllTables } from '../src/test/create-test-data-source';
import { seedVideo } from '../src/test/video-persistence';
import {
  StorageService,
  StorageOperationException,
} from '../src/storage/storage.service';
import {
  StorageTestWriters,
  publicRequest,
} from '../src/storage/storage-test-writers';
import type {
  UploadCreationResult,
  VideoStatusResult,
} from '../src/videos/videos.types';

type Json<T> = Omit<Response, 'body'> & { body: T };
type Signed = {
  parts: {
    partNumber: number;
    url: string;
    expiresAt: string;
    headers: { 'Content-MD5': string };
  }[];
};
type Listed = { parts: { partNumber: number; etag: string; size: string }[] };

process.env.VIDEO_UPLOAD_HTTP_ENABLED = 'true';
process.env.VIDEO_STORAGE_CAPACITY_PATH = process.env.SI0341_STORAGE_PATH;
process.env.VIDEO_STORAGE_OTHER_GROWTH_BYTES = '4294967296';
// Module loading/ts-jest transformation belongs outside the timed DB hook.

// AppModule reads the opt-in environment at module evaluation time, before the
// timed bootstrap hook; a hoisted static import would silently disable routes.

const { AppModule } =
  jest.requireActual<typeof import('../src/app.module')>('../src/app.module');

describe('SI-03.13 upload control (AppModule + PostgreSQL + MinIO)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let storage: StorageService;
  let throttle: ThrottlerStorageService;
  let token: string;
  let otherToken: string;
  let writers: StorageTestWriters;
  let retained = false;
  beforeAll(async () => {
    if (
      process.env.NODE_ENV !== 'test' ||
      process.env.DB_NAME !== 'streamtube_test_phase03_preflight_20261129' ||
      process.env.DB_DATABASE !== process.env.DB_NAME ||
      process.env.STORAGE_BUCKET !== 'streamtube-test'
    )
      throw new Error('Unsafe SI0313 environment');
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    console.info('SI0313_DI_COMPILED');
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(
      new DomainExceptionFilter(),
      new ValidationExceptionFilter(),
    );
    await app.init();
    console.info('SI0313_APP_INITIALIZED');
    db = app.get(DataSource);
    throttle = app.get<ThrottlerStorageService>(ThrottlerStorage);
  });
  beforeEach(async () => {
    if (retained) throw new Error('Unresolved test writer blocks further I/O');
    await cleanAllTables(db);
    throttle.storage.clear();
    writers = new StorageTestWriters();
    const owner = await seedVideo(db, '3');
    const other = await seedVideo(db, '3');
    await db.query('DELETE FROM videos');
    const jwt = app.get(JwtService);
    token = await jwt.signAsync({
      sub: owner.userId,
      email: `${owner.userId}@example.com`,
    });
    otherToken = await jwt.signAsync({
      sub: other.userId,
      email: `${other.userId}@example.com`,
    });
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    if (!db || !writers) return;
    try {
      await writers.drain(Date.now() + 3000);
      const rows = await db.query<{ original_key: string }[]>(
        'SELECT original_key FROM videos',
      );
      for (const row of rows) {
        storage = app.get(StorageService, { strict: false });
        for (const id of await storage.listMultipartForKey(row.original_key)) {
          await storage.abortMultipart(row.original_key, id);
          await expect(
            storage.listParts(row.original_key, id),
          ).rejects.toMatchObject({ errorCode: 'STORAGE_UPLOAD_NOT_FOUND' });
        }
        expect(await storage.listMultipartForKey(row.original_key)).toEqual([]);
        await expect(
          storage.headObject(row.original_key),
        ).rejects.toMatchObject({ errorCode: 'STORAGE_OBJECT_NOT_FOUND' });
      }
      // Isolated harness owns ALL capabilities and observed every client close.
      // Never pass that test-only knowledge to the production HTTP reconciler.
      await cleanAllTables(db);
    } catch {
      retained = true;
      throw new Error('Retained SI0313 claims: test cleanup unknown');
    }
  });
  afterAll(async () => {
    await app?.close();
    delete process.env.VIDEO_UPLOAD_HTTP_ENABLED;
    delete process.env.VIDEO_STORAGE_CAPACITY_PATH;
    delete process.env.VIDEO_STORAGE_OTHER_GROWTH_BYTES;
  });
  function auth() {
    return { Authorization: `Bearer ${token}` };
  }
  async function create(size = '3'): Promise<UploadCreationResult> {
    const res: Json<UploadCreationResult> = await request(app.getHttpServer())
      .post('/videos/upload-sessions')
      .set(auth())
      .send({ title: '  Explicit title  ', size, filename: 'clip.mp4' })
      .expect(201);
    expect(res.headers.location).toBe(`/videos/${res.body.videoId}`);
    expect(res.body.videoStatus).toBe('draft');
    return res.body;
  }
  function base(row: UploadCreationResult) {
    return `/videos/${row.videoId}/upload-sessions/${row.sessionId}`;
  }
  const md5 = createHash('md5').update('abc').digest('base64');

  it.each([undefined, '', '   ', 'x'.repeat(256), 123])(
    'rejects invalid explicit title %p before creating a draft',
    async (title) => {
      await request(app.getHttpServer())
        .post('/videos/upload-sessions')
        .set(auth())
        .send({ title, size: '3', filename: 'clip.mp4' })
        .expect(400);
      expect(await db.query('SELECT id FROM videos')).toEqual([]);
    },
  );
  it.each(['../clip.mp4', 'a/b.mp4', 'a\\b.mp4', 'a\n.mp4', '   '])(
    'rejects unsafe filename %p',
    async (filename) => {
      await request(app.getHttpServer())
        .post('/videos/upload-sessions')
        .set(auth())
        .send({ title: 'Title', size: '3', filename })
        .expect(400);
      expect(await db.query('SELECT id FROM videos')).toEqual([]);
    },
  );
  it('rejects oversize, nondecimal and unexpected media body fields', async () => {
    for (const body of [
      { size: '10000000001' },
      { size: 3 },
      { size: '03' },
      { size: '3', bytes: 'abc' },
    ]) {
      await request(app.getHttpServer())
        .post('/videos/upload-sessions')
        .set(auth())
        .send({ title: 'Title', filename: 'clip.mp4', ...body })
        .expect(400);
    }
  });
  it('authenticates before resource probing on every operation', async () => {
    const path = `/videos/${randomUUID()}/upload-sessions/${randomUUID()}`;
    for (const headers of [{}, { Authorization: 'Bearer invalid' }]) {
      await request(app.getHttpServer())
        .post('/videos/upload-sessions')
        .set(headers)
        .send({})
        .expect(401);
      await request(app.getHttpServer())
        .post(`${path}/part-urls`)
        .set(headers)
        .send({})
        .expect(401);
      await request(app.getHttpServer())
        .post(`${path}/completion`)
        .set(headers)
        .send({})
        .expect(401);
      await request(app.getHttpServer())
        .get(`${path}/parts`)
        .set(headers)
        .expect(401);
      await request(app.getHttpServer()).delete(path).set(headers).expect(401);
      await request(app.getHttpServer())
        .get(`/videos/${randomUUID()}`)
        .set(headers)
        .expect(401);
    }
  });
  it('commits durable201 and trimmed title with private status, completion validation and no byte route', async () => {
    const row = await create();
    expect(row).toMatchObject({
      status: 'uploading',
      partSize: 67108864,
      partCount: 1,
    });
    const res: Json<VideoStatusResult> = await request(app.getHttpServer())
      .get(`/videos/${row.videoId}`)
      .set(auth())
      .expect(200);
    expect(res.body.title).toBe('Explicit title');
    expect(Object.keys(res.body).sort()).toEqual(
      [
        'id',
        'title',
        'status',
        'generation',
        'size',
        'duration',
        'metadata',
        'failureCode',
        'createdAt',
        'updatedAt',
        'uploadSession',
        'streamUrl',
        'downloadUrl',
        'thumbnailUrl',
      ].sort(),
    );
    await request(app.getHttpServer())
      .post(`${base(row)}/completion`)
      .set(auth())
      .send({ parts: [] })
      .expect(400);
    await request(app.getHttpServer())
      .put(base(row))
      .set(auth())
      .send('abc')
      .expect(404);
  });
  // SI-03.14 cases authored before route implementation; NOT executed offline.
  it('validates completion bodies before freezing an intent', async () => {
    const row = await create();
    for (const body of [
      {},
      { parts: [] },
      { parts: [{ partNumber: 1, etag: 'x'.repeat(257) }] },
      {
        parts: [
          { partNumber: 1, etag: 'x' },
          { partNumber: 1, etag: 'x' },
        ],
      },
      { parts: [{ partNumber: 1, etag: 'x', bytes: 'forbidden' }] },
    ])
      await request(app.getHttpServer())
        .post(`${base(row)}/completion`)
        .set(auth())
        .send(body)
        .expect(400);
    expect(await db.query('SELECT id FROM video_processing_outbox')).toEqual(
      [],
    );
  });
  it('hides completion ownership and rejects missing real parts without enqueuing', async () => {
    const row = await create();
    const body = { parts: [{ partNumber: 1, etag: '"not-uploaded"' }] };
    await request(app.getHttpServer())
      .post(`${base(row)}/completion`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send(body)
      .expect(404);
    await request(app.getHttpServer())
      .post(`${base(row)}/completion`)
      .set(auth())
      .send(body)
      .expect(409);
    expect(await db.query('SELECT id FROM video_processing_outbox')).toEqual(
      [],
    );
  });
  it('preserves201 IDs on initial storage failure and resumes the same draft via signing', async () => {
    storage = app.get(StorageService, { strict: false });
    const fault = jest
      .spyOn(storage, 'createMultipart')
      .mockRejectedValueOnce(new StorageOperationException());
    const row = await create();
    fault.mockRestore();
    expect(row.status).toBe('initiating');
    // Failed remote attempt is ambiguous: recovery discovers, never creates blindly.
    await request(app.getHttpServer())
      .post(`${base(row)}/part-urls`)
      .set(auth())
      .send({ parts: [{ partNumber: 1, contentMD5: md5 }] })
      .expect(503);
    expect(await db.query('SELECT id FROM videos')).toHaveLength(1);
  });
  it('hides other owners, mismatched session IDs and nonexistent IDs uniformly', async () => {
    const row = await create();
    for (const path of [
      base(row),
      `/videos/${row.videoId}/upload-sessions/${randomUUID()}`,
    ]) {
      await request(app.getHttpServer())
        .get(`${path}/parts`)
        .set('Authorization', `Bearer ${otherToken}`)
        .expect(404);
      await request(app.getHttpServer())
        .post(`${path}/part-urls`)
        .set('Authorization', `Bearer ${otherToken}`)
        .send({ parts: [{ partNumber: 1, contentMD5: md5 }] })
        .expect(404);
      await request(app.getHttpServer())
        .delete(path)
        .set('Authorization', `Bearer ${otherToken}`)
        .expect(404);
    }
    await request(app.getHttpServer())
      .get(`/videos/${row.videoId}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(404);
    await request(app.getHttpServer())
      .get(`/videos/${row.videoId}/upload-sessions/${randomUUID()}/parts`)
      .set(auth())
      .expect(404);
  });
  it('uploads directly to MinIO, lists typed ETag/size and renews without extending24h', async () => {
    const row = await create();
    const signed: Json<Signed> = await request(app.getHttpServer())
      .post(`${base(row)}/part-urls`)
      .set(auth())
      .send({ parts: [{ partNumber: 1, contentMD5: md5 }] })
      .expect(200);
    const part = signed.body.parts[0];
    expect(new URL(part.url).searchParams.get('X-Amz-Expires')).toBe('900');
    expect(new URL(part.url).searchParams.get('X-Amz-SignedHeaders')).toContain(
      'content-md5',
    );
    expect(
      (
        await publicRequest(
          writers,
          part.url,
          'PUT',
          Buffer.from('abc'),
          part.headers,
        )
      ).status,
    ).toBe(200);
    const listed: Json<Listed> = await request(app.getHttpServer())
      .get(`${base(row)}/parts`)
      .set(auth())
      .expect(200);
    expect(listed.body.parts).toHaveLength(1);
    expect(listed.body.parts[0]).toMatchObject({ partNumber: 1, size: '3' });
    expect(listed.body.parts[0].etag).toEqual(expect.any(String));
    expect(Object.keys(listed.body.parts[0]).sort()).toEqual([
      'etag',
      'partNumber',
      'size',
    ]);
    await request(app.getHttpServer())
      .post(`${base(row)}/part-urls`)
      .set(auth())
      .send({ parts: [{ partNumber: 1, contentMD5: md5 }] })
      .expect(200);
    const status: Json<VideoStatusResult> = await request(app.getHttpServer())
      .get(`/videos/${row.videoId}`)
      .set(auth())
      .expect(200);
    expect(status.body.uploadSession?.expiresAt).toBe(row.expiresAt);
    await request(app.getHttpServer())
      .delete(base(row))
      .set(auth())
      .expect(503);
    const ledger = await db.query<
      { writer_state: string; last_signed_put_expires_at: Date }[]
    >(
      'SELECT writer_state,last_signed_put_expires_at FROM video_resource_reservations WHERE upload_session_id=$1',
      [row.sessionId],
    );
    expect(ledger[0].writer_state).not.toBe('released');
    expect(ledger[0].last_signed_put_expires_at).toBeInstanceOf(Date);
    await request(app.getHttpServer())
      .post(`${base(row)}/part-urls`)
      .set(auth())
      .send({ parts: [{ partNumber: 1, contentMD5: md5 }] })
      .expect(409);
  });
  it('rejects invalid batch, duplicates, geometry and noncanonical MD5', async () => {
    const row = await create();
    for (const parts of [
      [],
      Array.from({ length: 13 }, (_, i) => ({
        partNumber: i + 1,
        contentMD5: md5,
      })),
      [
        { partNumber: 1, contentMD5: md5 },
        { partNumber: 1, contentMD5: md5 },
      ],
      [{ partNumber: 2, contentMD5: md5 }],
      [{ partNumber: 1, contentMD5: 'not-md5' }],
    ]) {
      await request(app.getHttpServer())
        .post(`${base(row)}/part-urls`)
        .set(auth())
        .send({ parts })
        .expect(400);
    }
  });
  it('aborts unsigned sessions idempotently without deleting the video', async () => {
    const row = await create();
    await request(app.getHttpServer())
      .delete(base(row))
      .set(auth())
      .expect(204);
    await request(app.getHttpServer())
      .delete(base(row))
      .set(auth())
      .expect(204);
    const res: Json<VideoStatusResult> = await request(app.getHttpServer())
      .get(`/videos/${row.videoId}`)
      .set(auth())
      .expect(200);
    expect(res.body.uploadSession?.status).toBe('aborted');
  });
  it('rejects expired sessions without releasing uncertain capacity', async () => {
    const row = await create();
    await db.query(
      "UPDATE video_upload_sessions SET created_at=created_at-interval '25 hours',expires_at=expires_at-interval '25 hours' WHERE id=$1",
      [row.sessionId],
    );
    await request(app.getHttpServer())
      .post(`${base(row)}/part-urls`)
      .set(auth())
      .send({ parts: [{ partNumber: 1, contentMD5: md5 }] })
      .expect(409);
    await request(app.getHttpServer())
      .get(`${base(row)}/parts`)
      .set(auth())
      .expect(409);
    expect(
      await db.query(
        "SELECT id FROM video_resource_reservations WHERE upload_session_id=$1 AND writer_state<>'released'",
        [row.sessionId],
      ),
    ).toHaveLength(1);
  });
  it('uses per-operation identity limits without changing auth default10/min', async () => {
    const missing = `/videos/${randomUUID()}`;
    const read = await request(app.getHttpServer())
      .get(missing)
      .set(auth())
      .expect(404);
    expect(read.headers['x-ratelimit-limit']).toBe('1200');
    const mutate = await request(app.getHttpServer())
      .delete(`${missing}/upload-sessions/${randomUUID()}`)
      .set(auth())
      .expect(404);
    expect(mutate.headers['x-ratelimit-limit']).toBe('120');
    for (let i = 0; i < 10; i++)
      await request(app.getHttpServer())
        .post('/videos/upload-sessions')
        .set(auth())
        .send({})
        .expect(400);
    await request(app.getHttpServer())
      .post('/videos/upload-sessions')
      .set(auth())
      .send({})
      .expect(429);
    await request(app.getHttpServer())
      .post('/videos/upload-sessions')
      .set('Authorization', `Bearer ${otherToken}`)
      .send({})
      .expect(400);
    const authRead = await request(app.getHttpServer())
      .get('/auth/me')
      .set(auth());
    expect(authRead.headers['x-ratelimit-limit']).toBe('10');
  });
});
