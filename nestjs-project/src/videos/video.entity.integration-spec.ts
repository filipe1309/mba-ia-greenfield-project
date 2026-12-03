import { Test, type TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { User } from '../users/entities/user.entity';
import { Channel } from '../channels/entities/channel.entity';
import { RefreshToken } from '../auth/entities/refresh-token.entity';
import { VerificationToken } from '../auth/entities/verification-token.entity';
import { createTestDataSource } from '../test/create-test-data-source';
import { cleanAllTables } from '../test/create-test-data-source';
import { randomUUID } from 'node:crypto';
import {
  seedVideo,
  seedSession,
  validMediaMetadata,
} from '../test/video-persistence';
import { Video } from './entities/video.entity';
import { UploadSession } from './entities/upload-session.entity';

describe('Video persistence (integration)', () => {
  let module: TestingModule;
  let db: DataSource;

  beforeAll(async () => {
    module = await Test.createTestingModule({
      providers: [
        {
          provide: DataSource,
          useFactory: async () => {
            const source = createTestDataSource(
              [User, Channel, RefreshToken, VerificationToken],
              { synchronize: false },
            );
            return await source.initialize();
          },
        },
      ],
    }).compile();
    db = module.get(DataSource);
  });

  afterAll(async () => {
    if (db?.isInitialized) await db.destroy();
    await module?.close();
  });

  beforeEach(async () => {
    await cleanAllTables(db);
  });

  it('rejects null, empty, whitespace, untrimmed and excessive titles in PostgreSQL', async () => {
    const { videoId } = await seedVideo(db, '1');
    for (const title of [null, '', ' ', '\t\n', ' padded ', 'x'.repeat(256)]) {
      await expect(
        db.query('UPDATE videos SET title=$2 WHERE id=$1', [videoId, title]),
      ).rejects.toMatchObject({
        code: title === null ? '23502' : title.length > 255 ? '22001' : '23514',
      });
    }
  });

  it('requires an explicit title on new rows, with no silent database default', async () => {
    const { channelId } = await seedVideo(db, '1');
    await expect(
      db.query(
        'INSERT INTO videos(channel_id,original_key,original_size) VALUES($1,$2,1)',
        [channelId, `missing-title/${randomUUID()}`],
      ),
    ).rejects.toMatchObject({ code: '23502' });
  });

  it.each(['a', 'x'.repeat(255), 'Vídeo de apresentação 🎬'])(
    'preserves valid explicit title %s',
    async (title) => {
      const { videoId } = await seedVideo(db, '1');
      await db.query('UPDATE videos SET title=$2 WHERE id=$1', [
        videoId,
        title,
      ]);
      const [row] = await db.query<{ title: string }[]>(
        'SELECT title FROM videos WHERE id=$1',
        [videoId],
      );
      expect(row.title).toBe(title);
    },
  );

  it('excludes keys, upload ID, frozen manifest and leases from default repository reads', async () => {
    const { videoId } = await seedVideo(db, '1');
    const sessionId = await seedSession(db, videoId, '1');
    await db.query(
      "UPDATE videos SET playback_key='playback/private',thumbnail_key='thumbnail/private',processing_fence=9007199254740993,lease_until=now() WHERE id=$1",
      [videoId],
    );
    await db.query(
      "UPDATE video_upload_sessions SET status='completing',manifest=$2,upload_id='private-multipart-id',lease_token=$3,lease_until=now() WHERE id=$1",
      [
        sessionId,
        JSON.stringify([{ partNumber: 1, etag: 'private-etag' }]),
        randomUUID(),
      ],
    );
    const video = await db
      .getRepository(Video)
      .findOneByOrFail({ id: videoId });
    for (const field of [
      'original_key',
      'playback_key',
      'thumbnail_key',
      'processing_fence',
      'lease_until',
    ])
      expect(JSON.parse(JSON.stringify(video)) as unknown).not.toHaveProperty(
        field,
      );
    const session = await db
      .getRepository(UploadSession)
      .findOneByOrFail({ id: sessionId });
    for (const field of ['upload_id', 'manifest', 'lease_token', 'lease_until'])
      expect(JSON.parse(JSON.stringify(session)) as unknown).not.toHaveProperty(
        field,
      );
    const internal = await db
      .getRepository(Video)
      .createQueryBuilder('video')
      .addSelect(['video.original_key', 'video.processing_fence'])
      .where('video.id=:id', { id: videoId })
      .getOneOrFail();
    expect(internal.original_key).toBe(`original/${videoId}`);
    expect(internal.processing_fence).toBe('9007199254740993');
  });

  it('accepts closed metadata with nullable playback and rejects nested arbitrary data', async () => {
    const { videoId } = await seedVideo(db);
    const original = validMediaMetadata();
    await db.query('UPDATE videos SET metadata=$2 WHERE id=$1', [
      videoId,
      { original, playback: null },
    ]);
    for (const bad of [
      { ...original, tags: { secret: 'raw-ffprobe' } },
      { ...original, width: 0 },
      { ...original, frameRate: { numerator: 30, denominator: 0 } },
      { ...original, container: 'unknown' },
      { ...original, duration: -1 },
      { ...original, rotation: 360 },
      {
        ...original,
        audio: { codec: 'aac', channels: 2, sampleRate: 48000, url: 'secret' },
      },
      {},
    ]) {
      await expect(
        db.query('UPDATE videos SET metadata=$2 WHERE id=$1', [
          videoId,
          { original: bad, playback: null },
        ]),
      ).rejects.toMatchObject({ code: '23514' });
    }
  });

  it.each(['original', 'playback'] as const)(
    'rejects non-string pixelFormat on %s even in otherwise complete ready rows',
    async (side) => {
      const { videoId } = await seedVideo(db, '1');
      for (const pixelFormat of [123, true]) {
        const metadata = {
          original: validMediaMetadata(),
          playback: validMediaMetadata(),
          [side]: { ...validMediaMetadata(), pixelFormat },
        };
        await expect(
          db.query(
            "UPDATE videos SET status='ready',original_sha256=$2,playback_key='playback/g1/f1',thumbnail_key='jpeg/g1/f1',playback_size=2,duration=5,processing_fence=1,metadata=$3 WHERE id=$1",
            [videoId, 'a'.repeat(64), metadata],
          ),
        ).rejects.toMatchObject({ code: '23514' });
      }
    },
  );

  it.each([
    { pixelFormat: 'yuv444p' },
    { container: 'mov' },
    { videoCodec: 'hevc' },
    { rotation: 90 },
    { sampleAspectRatio: { numerator: 4, denominator: 3 } },
    { width: 641 },
    { height: 361 },
    { displayWidth: 1280 },
    { displayHeight: 720 },
    { audio: { codec: 'opus', channels: 2, sampleRate: 48000 } },
    { audio: { codec: 'aac', channels: 6, sampleRate: 48000 } },
    { colorTransfer: 'smpte2084' },
    { colorTransfer: 'arib-std-b67' },
  ])(
    'rejects playback outside the public output contract: %j',
    async (change) => {
      const { videoId } = await seedVideo(db, '1');
      await expect(
        db.query(
          "UPDATE videos SET status='ready',original_sha256=$2,playback_key='playback/g1/f1',thumbnail_key='jpeg/g1/f1',playback_size=2,duration=5,processing_fence=1,metadata=$3 WHERE id=$1",
          [
            videoId,
            'a'.repeat(64),
            {
              original: validMediaMetadata(),
              playback: { ...validMediaMetadata(), ...change },
            },
          ],
        ),
      ).rejects.toMatchObject({ code: '23514' });
    },
  );

  it.each(['original', 'playback'] as const)(
    'rejects unreduced SAR/frameRate on %s',
    async (side) => {
      const { videoId } = await seedVideo(db);
      for (const [field, fraction] of [
        ['sampleAspectRatio', { numerator: 2, denominator: 2 }],
        ['frameRate', { numerator: 60, denominator: 2 }],
      ] as const) {
        await expect(
          db.query('UPDATE videos SET metadata=$2 WHERE id=$1', [
            videoId,
            {
              original: validMediaMetadata(),
              playback: validMediaMetadata(),
              [side]: { ...validMediaMetadata(), [field]: fraction },
            },
          ]),
        ).rejects.toMatchObject({ code: '23514' });
      }
    },
  );

  it.each(['original', 'playback'] as const)(
    'rejects malformed rational values on %s without invalid casts',
    async (side) => {
      const { videoId } = await seedVideo(db);
      for (const field of ['sampleAspectRatio', 'frameRate']) {
        for (const fraction of [
          { numerator: 0, denominator: 1 },
          { numerator: -1, denominator: 1 },
          { numerator: 1.5, denominator: 1 },
          { numerator: 9007199254740992, denominator: 1 },
          { numerator: 'invalid', denominator: 1 },
          { numerator: true, denominator: 1 },
          { numerator: 1, denominator: 0 },
          { numerator: 1, denominator: -1 },
          { numerator: 1, denominator: 1.5 },
          { numerator: 1, denominator: 9007199254740992 },
          { numerator: 1, denominator: 'invalid' },
          { numerator: 1, denominator: null },
          { numerator: 1 },
          { denominator: 1 },
          null,
        ]) {
          await expect(
            db.query('UPDATE videos SET metadata=$2 WHERE id=$1', [
              videoId,
              {
                original: validMediaMetadata(),
                playback: validMediaMetadata(),
                [side]: { ...validMediaMetadata(), [field]: fraction },
              },
            ]),
          ).rejects.toMatchObject({ code: '23514' });
        }
      }
    },
  );

  it('accepts reduced rates, original formats and nullable/mono/stereo AAC output', async () => {
    const { videoId } = await seedVideo(db);
    for (const frameRate of [
      { numerator: 30, denominator: 1 },
      { numerator: 30000, denominator: 1001 },
    ]) {
      for (const audio of [
        null,
        { codec: 'aac', channels: 1, sampleRate: 48000 },
        { codec: 'aac', channels: 2, sampleRate: 48000 },
      ]) {
        await expect(
          db.query('UPDATE videos SET metadata=$2 WHERE id=$1', [
            videoId,
            {
              original: {
                ...validMediaMetadata(),
                pixelFormat: 'yuv444p',
                rotation: 90,
                container: 'mov',
                videoCodec: 'hevc',
                sampleAspectRatio: { numerator: 4, denominator: 3 },
              },
              playback: { ...validMediaMetadata(), frameRate, audio },
            },
          ]),
        ).resolves.toBeDefined();
      }
    }
  });

  it('rejects internally valid session geometry that disagrees with declared original size', async () => {
    const { videoId } = await seedVideo(db);
    await expect(seedSession(db, videoId, '1')).rejects.toMatchObject({
      code: '23503',
    });
    const sessionId = await seedSession(db, videoId);
    await expect(
      db.query(
        'UPDATE video_upload_sessions SET expected_size=1,part_count=1 WHERE id=$1',
        [sessionId],
      ),
    ).rejects.toMatchObject({ code: '23503' });
    await expect(
      db.query('UPDATE videos SET original_size=1 WHERE id=$1', [videoId]),
    ).rejects.toMatchObject({ code: '23503' });
  });

  it('requires valid metadata for ready while permitting playback larger than input', async () => {
    const { videoId } = await seedVideo(db, '1');
    const metadata = {
      original: validMediaMetadata(),
      playback: validMediaMetadata(),
    };
    await db.query(
      "UPDATE videos SET status='ready',original_sha256=$2,playback_key='playback/g1/f1',thumbnail_key='jpeg/g1/f1',playback_size=10000000001,duration=5,processing_fence=1,metadata=$3 WHERE id=$1",
      [videoId, 'a'.repeat(64), metadata],
    );
    const stored = await db
      .getRepository(Video)
      .findOneByOrFail({ id: videoId });
    expect(stored.playback_size).toBe('10000000001');
    expect(stored.metadata).toEqual(metadata);
    await expect(
      db.query('UPDATE videos SET metadata=$2 WHERE id=$1', [
        videoId,
        { original: {}, playback: {} },
      ]),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('defaults to draft/generation1/fence0 and preserves decimal bigint JSON', async () => {
    const { videoId } = await seedVideo(db);
    const [video] = await db.query<Record<string, unknown>[]>(
      'SELECT * FROM videos WHERE id=$1',
      [videoId],
    );
    expect(video).toMatchObject({
      status: 'draft',
      generation: 1,
      processing_fence: '0',
      original_size: '10000000000',
      metadata: null,
      playback_size: null,
      duration: null,
    });
    expect(JSON.parse(JSON.stringify(video))).toMatchObject({
      original_size: '10000000000',
    });
  });

  it('defaults initiating sessions to exact 64MiB geometry, null manifest and absolute24h', async () => {
    const { videoId } = await seedVideo(db);
    const sessionId = await seedSession(db, videoId);
    const [session] = await db.query<Record<string, unknown>[]>(
      'SELECT *, EXTRACT(EPOCH FROM expires_at-created_at)::integer AS lifetime FROM video_upload_sessions WHERE id=$1',
      [sessionId],
    );
    expect(session).toMatchObject({
      status: 'initiating',
      generation: 1,
      expected_size: '10000000000',
      part_size: 67108864,
      part_count: 150,
      lifetime: 86400,
      manifest: null,
      upload_id: null,
      lease_token: null,
    });
    await expect(
      db.query(
        "UPDATE video_upload_sessions SET expires_at=expires_at+interval '1 second' WHERE id=$1",
        [sessionId],
      ),
    ).rejects.toMatchObject({ code: '23514' });
    const [last] = await db.query<{ bytes: string }[]>(
      'SELECT (expected_size-(part_count-1)::bigint*part_size)::text AS bytes FROM video_upload_sessions WHERE id=$1',
      [sessionId],
    );
    expect(last.bytes).toBe('779264');
  });

  it.each(['0', '-1', '10000000001'])(
    'rejects original size %s',
    async (size) => {
      const { channelId } = await seedVideo(db);
      await expect(
        db.query(
          "INSERT INTO videos(channel_id,original_key,original_size,title) VALUES($1,$2,$3,'Size fixture')",
          [channelId, randomUUID(), size],
        ),
      ).rejects.toMatchObject({ code: '23514' });
    },
  );

  it.each(['1', '67108864', '67108865'])(
    'accepts exact boundary geometry for size %s',
    async (size) => {
      const { videoId } = await seedVideo(db, size);
      await expect(seedSession(db, videoId, size)).resolves.toEqual(
        expect.any(String),
      );
    },
  );

  it('rejects duplicate original keys, session identity and invalid geometry', async () => {
    const { videoId, channelId } = await seedVideo(db);
    const sessionId = await seedSession(db, videoId);
    await expect(
      db.query(
        "INSERT INTO videos(channel_id,original_key,original_size,title) VALUES($1,$2,1,'Duplicate fixture')",
        [channelId, `original/${videoId}`],
      ),
    ).rejects.toMatchObject({ code: '23505' });
    await expect(seedSession(db, videoId)).rejects.toMatchObject({
      code: '23505',
    });
    for (const change of [
      'part_size=70254592',
      'part_count=149',
      'expected_size=0',
      'generation=0',
      "status='unknown'",
      "manifest='[]'::jsonb",
    ]) {
      await expect(
        db.query(`UPDATE video_upload_sessions SET ${change} WHERE id=$1`, [
          sessionId,
        ]),
      ).rejects.toMatchObject({ code: '23514' });
    }
  });

  it('enforces FK RESTRICT without implicit deletion of a video or its session', async () => {
    const { videoId, channelId } = await seedVideo(db);
    await seedSession(db, videoId);
    await expect(
      db.query(
        "INSERT INTO videos(channel_id,original_key,original_size,title) VALUES($1,$2,1,'FK fixture')",
        [randomUUID(), randomUUID()],
      ),
    ).rejects.toMatchObject({ code: '23503' });
    await expect(
      db.query('DELETE FROM channels WHERE id=$1', [channelId]),
    ).rejects.toMatchObject({ code: '23503' });
    await expect(
      db.query('DELETE FROM videos WHERE id=$1', [videoId]),
    ).rejects.toMatchObject({ code: '23503' });
  });

  it('rejects invalid states, nonfinite duration, negative fence, open metadata and premature ready', async () => {
    const { videoId } = await seedVideo(db);
    for (const change of [
      "status='published'",
      'generation=0',
      'processing_fence=-1',
      "duration='NaN'::float8",
      "duration='Infinity'::float8",
      "metadata='{}'::jsonb",
      'metadata=\'{"original":{},"playback":null,"url":"secret"}\'::jsonb',
      "status='ready'",
    ]) {
      await expect(
        db.query(`UPDATE videos SET ${change} WHERE id=$1`, [videoId]),
      ).rejects.toMatchObject({ code: '23514' });
    }
  });

  it('provides migrated draft and upload-session tables, not synchronized test residue', async () => {
    const tables = await db.query<{ table_name: string }[]>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('videos','video_upload_sessions') ORDER BY table_name`,
    );
    expect(tables.map((table) => table.table_name)).toEqual([
      'video_upload_sessions',
      'videos',
    ]);
  });
});
