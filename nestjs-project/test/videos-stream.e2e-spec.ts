import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard';
import { ChannelsService } from '../src/channels/channels.service';
import { DomainExceptionFilter } from '../src/common/filters/domain-exception.filter';
import storageConfig from '../src/config/storage.config';
import { StorageModule } from '../src/storage/storage.module';
import {
  createTestDataSource,
  cleanAllTables,
} from '../src/test/create-test-data-source';
import { seedVideo, validMediaMetadata } from '../src/test/video-persistence';
import { VideoReadController } from '../src/videos/video-read.controller';
import { VideoReadService } from '../src/videos/video-read.service';

// Read-only HTTP harness: real disposable PostgreSQL, JWT, throttle and SDK
// signing. No worker/ready promotion proof or storage object writes. Destination
// 200/206/416, media validity and browser playback require separate real I/O.
describe('SI-03.16 private ready resolvers (HTTP + PostgreSQL + SDK signing)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let ownerToken: string;
  let otherToken: string;
  let videoId: string;
  const kinds = ['stream', 'download', 'thumbnail'] as const;
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, load: [storageConfig] }),
        StorageModule,
        JwtModule.register({
          secret: 'si0316-test-only-secret',
          signOptions: { expiresIn: '5m' },
        }),
        ThrottlerModule.forRoot([{ ttl: 60000, limit: 1200 }]),
      ],
      controllers: [VideoReadController],
      providers: [
        {
          provide: DataSource,
          useFactory: async () =>
            await createTestDataSource([], { synchronize: false }).initialize(),
        },
        ChannelsService,
        VideoReadService,
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: ThrottlerGuard },
      ],
    }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new DomainExceptionFilter());
    await app.init();
    db = module.get(DataSource);
    await cleanAllTables(db);
    const owner = await seedVideo(db, '3');
    const other = await seedVideo(db, '3');
    videoId = owner.videoId;
    const jwt = module.get(JwtService);
    ownerToken = await jwt.signAsync({
      sub: owner.userId,
      email: `${owner.userId}@example.com`,
    });
    otherToken = await jwt.signAsync({
      sub: other.userId,
      email: `${other.userId}@example.com`,
    });
  });
  beforeEach(async () => {
    // Test-only ready seed, never a production ready setter or media proof.
    const media = validMediaMetadata();
    await db.query(
      `UPDATE videos SET status='ready',processing_fence=1,
      playback_key=$2,thumbnail_key=$3,playback_size=3,duration=5,
      original_sha256=$4,metadata=$5,title=$6 WHERE id=$1`,
      [
        videoId,
        `normalized/${videoId}/g1/f1/playback.mp4`,
        `normalized/${videoId}/g1/f1/thumbnail.jpg`,
        'a'.repeat(64),
        { original: media, playback: media },
        'Café 💻',
      ],
    );
  });
  afterAll(async () => {
    try {
      if (db?.isInitialized) await cleanAllTables(db);
    } finally {
      try {
        await app?.close();
      } finally {
        if (db?.isInitialized) await db.destroy();
      }
    }
  });
  function resolve(method: 'GET' | 'HEAD', id: string, kind: string) {
    const client = request(app.getHttpServer());
    const path = `/videos/${id}/${kind}`;
    return method === 'HEAD' ? client.head(path) : client.get(path);
  }
  for (const kind of kinds) {
    for (const method of ['GET', 'HEAD'] as const) {
      it(`${method} ${kind}: authenticates before ownership, readiness or malformed Range`, async () => {
        await resolve(method, videoId, kind).set('Range', 'bad').expect(401);
        for (const token of ['', 'invalid']) {
          await resolve(method, videoId, kind)
            .set('Authorization', `Bearer ${token}`)
            .set('Range', 'bad')
            .expect(401);
        }
        for (const id of [videoId, randomUUID(), 'invalid']) {
          await resolve(method, id, kind)
            .set('Authorization', `Bearer ${otherToken}`)
            .set('Range', 'bad')
            .expect(404);
        }
      });
      it(`${method} ${kind}: only ready redirects with no-store, 300s and normalized destination headers`, async () => {
        const response = await resolve(method, videoId, kind)
          .set('Authorization', `Bearer ${ownerToken}`)
          .expect(307);
        expect(response.headers['cache-control']).toBe('no-store');
        expect(response.text ?? '').toBe('');
        const location = new URL(response.headers.location);
        expect(location.searchParams.get('X-Amz-Expires')).toBe('300');
        expect(location.pathname).toContain(
          kind === 'thumbnail' ? '/thumbnail.jpg' : '/playback.mp4',
        );
        expect(location.pathname).not.toContain('original');
        expect(location.searchParams.get('response-content-type')).toBe(
          kind === 'thumbnail' ? 'image/jpeg' : 'video/mp4',
        );
        expect(
          location.searchParams.get('response-content-disposition'),
        ).toContain(kind === 'download' ? 'attachment;' : 'inline;');
        expect(
          location.searchParams.get('response-content-disposition'),
        ).toContain("filename*=UTF-8''Caf%C3%A9%20%F0%9F%92%BB");
        expect(location.searchParams.get('X-Amz-SignedHeaders')).not.toContain(
          'range',
        );
        expect(location.searchParams.has('Range')).toBe(false);
      });
      it(`${method} ${kind}: rejects all private non-ready states without Location or private data`, async () => {
        for (const status of ['draft', 'processing', 'failed']) {
          await db.query('UPDATE videos SET status=$2 WHERE id=$1', [
            videoId,
            status,
          ]);
          const response = await resolve(method, videoId, kind)
            .set('Authorization', `Bearer ${ownerToken}`)
            .expect(409);
          expect(response.headers.location).toBeUndefined();
          if (method === 'GET')
            expect(response.body).toEqual({
              statusCode: 409,
              error: 'VIDEO_NOT_READY',
              message: 'Video is not ready',
            });
          else expect(response.text ?? '').toBe('');
        }
      });
    }
    it(`${kind}: GET rejects malformed/multiple Range, delegates valid out-of-bounds, HEAD ignores Range`, async () => {
      for (const range of ['bad', 'bytes=0-1,4-5', 'bytes=4-2']) {
        const response = await resolve('GET', videoId, kind)
          .set('Authorization', `Bearer ${ownerToken}`)
          .set('Range', range)
          .expect(400);
        expect(response.body).toEqual({
          statusCode: 400,
          error: 'INVALID_RANGE',
          message: 'A single valid byte range is required',
        });
        expect(response.headers.location).toBeUndefined();
        await resolve('HEAD', videoId, kind)
          .set('Authorization', `Bearer ${ownerToken}`)
          .set('Range', range)
          .expect(307);
      }
      for (const range of [
        'bytes=0-1',
        'bytes=1-',
        'bytes=-2',
        'bytes=999999999999999999999-',
      ]) {
        await resolve('GET', videoId, kind)
          .set('Authorization', `Bearer ${ownerToken}`)
          .set('Range', range)
          .expect(307);
      }
    });
  }
  it('distinguishes real HEAD signing from GET signing for the same stable resource', async () => {
    const get = await resolve('GET', videoId, 'stream')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(307);
    const head = await resolve('HEAD', videoId, 'stream')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(307);
    const getUrl = new URL(get.headers.location);
    const headUrl = new URL(head.headers.location);
    expect(getUrl.pathname).toBe(headUrl.pathname);
    expect(getUrl.searchParams.get('X-Amz-Signature')).not.toBe(
      headUrl.searchParams.get('X-Amz-Signature'),
    );
  });
});
