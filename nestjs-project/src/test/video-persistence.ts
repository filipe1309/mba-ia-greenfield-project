import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { createTestDataSource } from './create-test-data-source';
import type { MediaMetadata } from '../videos/video-metadata';

export function validMediaMetadata(): MediaMetadata {
  return {
    container: 'mp4',
    videoCodec: 'h264',
    width: 640,
    height: 360,
    displayWidth: 640,
    displayHeight: 360,
    rotation: 0,
    sampleAspectRatio: { numerator: 1, denominator: 1 },
    frameRate: { numerator: 30, denominator: 1 },
    duration: 5,
    pixelFormat: 'yuv420p',
    colorSpace: null,
    colorTransfer: null,
    colorPrimaries: null,
    audio: null,
  };
}

export async function videoPersistenceContext() {
  const module = await Test.createTestingModule({
    providers: [
      {
        provide: DataSource,
        useFactory: async () =>
          await createTestDataSource([], { synchronize: false }).initialize(),
      },
    ],
  }).compile();
  const db = module.get(DataSource);
  return {
    db,
    close: async () => {
      await db.destroy();
      await module.close();
    },
  };
}

export async function seedVideo(db: DataSource, size = '10000000000') {
  const userId = randomUUID();
  const channelId = randomUUID();
  const videoId = randomUUID();
  await db.query('INSERT INTO users(id,email,password) VALUES($1,$2,$3)', [
    userId,
    `${userId}@example.com`,
    'hashed',
  ]);
  await db.query(
    'INSERT INTO channels(id,name,nickname,user_id) VALUES($1,$2,$3,$4)',
    [channelId, 'Video owner', channelId, userId],
  );
  await db.query(
    "INSERT INTO videos(id,channel_id,original_key,original_size,title) VALUES($1,$2,$3,$4,'Fixture video')",
    [videoId, channelId, `original/${videoId}`, size],
  );
  return { userId, channelId, videoId };
}

export async function seedSession(
  db: DataSource,
  videoId: string,
  size = '10000000000',
) {
  const rows = await db.query<{ id: string }[]>(
    'INSERT INTO video_upload_sessions(video_id,expected_size,part_count) VALUES($1,$2,$3) RETURNING id',
    [videoId, size, Math.ceil(Number(size) / 67108864)],
  );
  return rows[0].id;
}
