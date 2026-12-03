import { Inject, Injectable } from '@nestjs/common';
import { DataSource, QueryFailedError } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { VIDEO_ID_FACTORY, VIDEO_CREATION } from './videos.constants';
import type { UploadSnapshot } from './videos.types';
import { PHASE03_DEFAULTS } from '../config/phase03.constants';
import { StorageOperationException } from '../storage/storage.service';
@Injectable()
export class UploadCreationStoreService {
  constructor(
    private readonly db: DataSource,
    @Inject(VIDEO_ID_FACTORY) private readonly uuid: () => string,
  ) {}

  async createDraft(
    channelId: string,
    size: string,
    title: string,
  ): Promise<UploadSnapshot> {
    // Each collision attempt has its own transaction; a failed PG transaction
    // is never reused. Retry only identity UNIQUE violations, not FK/check errors.
    for (
      let attempt = 0;
      attempt < VIDEO_CREATION.collisionAttempts;
      attempt++
    ) {
      const videoId = this.uuid();
      const sessionId = this.uuid();
      const originalKey = `videos/${videoId}/g1/original`;
      try {
        return await this.db.transaction(async (manager) => {
          await manager.query(
            `INSERT INTO videos(id,channel_id,original_key,original_size,title) VALUES($1,$2,$3,$4,$5)`,
            [videoId, channelId, originalKey, size, title],
          );
          const [session] = await manager.query<{ expires_at: Date }[]>(
            `INSERT INTO video_upload_sessions(id,video_id,expected_size,part_count) VALUES($1,$2,$3,$4) RETURNING expires_at`,
            [
              sessionId,
              videoId,
              size,
              Math.ceil(Number(size) / PHASE03_DEFAULTS.partSizeBytes),
            ],
          );
          return {
            videoId,
            sessionId,
            generation: 1,
            originalKey,
            expectedSize: size,
            partSize: PHASE03_DEFAULTS.partSizeBytes,
            partCount: Math.ceil(Number(size) / PHASE03_DEFAULTS.partSizeBytes),
            expiresAt: session.expires_at,
            status: 'initiating',
            videoStatus: 'draft',
          };
        });
      } catch (error) {
        if (
          !(error instanceof QueryFailedError) ||
          !('code' in error) ||
          error.code !== '23505' ||
          !('constraint' in error) ||
          ![
            'PK_e4c86c0cf95aff16e9fb8220f6b',
            'UQ_67f694817d0262c0bfcec39da21',
            'PK_5a2a42f1ce605d933b96cda5f9f',
          ].includes(String(error.constraint))
        )
          throw error;
        if (attempt === VIDEO_CREATION.collisionAttempts - 1)
          throw new StorageOperationException();
      }
    }
    throw new StorageOperationException();
  }

  async claim(
    snapshot: UploadSnapshot,
  ): Promise<{ token: string; reconcile: boolean } | null> {
    return await this.db.transaction(async (manager) => {
      const [previous] = await manager.query<{ lease_token: string | null }[]>(
        `SELECT lease_token FROM video_upload_sessions WHERE id=$1 AND video_id=$2 AND generation=$3
				 AND status='initiating' AND expires_at>clock_timestamp()
				 AND (lease_until IS NULL OR lease_until<=clock_timestamp()) FOR UPDATE`,
        [snapshot.sessionId, snapshot.videoId, snapshot.generation],
      );
      if (!previous) return null;
      const token = randomUUID();
      const [, affected] = await manager.query<[unknown[], number]>(
        `UPDATE video_upload_sessions s SET lease_token=$4,lease_until=clock_timestamp()+interval '60 seconds',updated_at=clock_timestamp()
				 WHERE s.id=$1 AND s.video_id=$2 AND s.generation=$3 AND EXISTS
				 (SELECT 1 FROM videos v WHERE v.id=s.video_id AND v.generation=s.generation AND v.status='draft')`,
        [snapshot.sessionId, snapshot.videoId, snapshot.generation, token],
      );
      return affected === 1
        ? { token, reconcile: previous.lease_token !== null }
        : null;
    });
  }

  async finish(
    snapshot: UploadSnapshot,
    token: string,
    uploadId: string,
  ): Promise<boolean> {
    const [, affected] = await this.db.query<[unknown[], number]>(
      `UPDATE video_upload_sessions s SET status='uploading',upload_id=$5,lease_token=NULL,lease_until=NULL,updated_at=clock_timestamp()
			 WHERE s.id=$1 AND s.video_id=$2 AND s.generation=$3 AND s.status='initiating' AND s.lease_token=$4
			 AND s.lease_until>clock_timestamp() AND s.expires_at>clock_timestamp()
			 AND EXISTS(SELECT 1 FROM videos v WHERE v.id=s.video_id AND v.generation=s.generation AND v.status='draft')`,
      [
        snapshot.sessionId,
        snapshot.videoId,
        snapshot.generation,
        token,
        uploadId,
      ],
    );
    return affected === 1;
  }

  async heartbeat(snapshot: UploadSnapshot, token: string): Promise<void> {
    const [, affected] = await this.db.query<[unknown[], number]>(
      `UPDATE video_upload_sessions s SET lease_until=clock_timestamp()+interval '60 seconds'
       WHERE s.id=$1 AND s.video_id=$2 AND s.generation=$3 AND s.status='initiating' AND s.lease_token=$4
       AND s.lease_until>clock_timestamp() AND s.expires_at>clock_timestamp()
         AND EXISTS(SELECT 1 FROM videos v WHERE v.id=s.video_id AND v.generation=s.generation AND v.status='draft')`,
      [snapshot.sessionId, snapshot.videoId, snapshot.generation, token],
    );
    if (affected !== 1) throw new StorageOperationException();
  }

  async currentUpload(snapshot: UploadSnapshot): Promise<string | null> {
    const [row] = await this.db.query<{ upload_id: string }[]>(
      `SELECT s.upload_id FROM video_upload_sessions s JOIN videos v ON v.id=s.video_id
			 WHERE s.id=$1 AND s.video_id=$2 AND s.generation=$3 AND v.generation=s.generation
			 AND v.status='draft' AND s.status='uploading' AND s.expires_at>clock_timestamp()`,
      [snapshot.sessionId, snapshot.videoId, snapshot.generation],
    );
    return row?.upload_id ?? null;
  }

  async defer(
    snapshot: UploadSnapshot,
    token: string,
    noRemoteAttempt: boolean,
  ): Promise<void> {
    // Keep the token as a durable uncertainty marker. Only pre-I/O denial may
    // clear it; expiry or a lost response must NOT authorize another create.
    await this.db.query(
      `UPDATE video_upload_sessions SET lease_until=NULL,lease_token=CASE WHEN $5 THEN NULL ELSE lease_token END,
			 updated_at=clock_timestamp() WHERE id=$1 AND video_id=$2 AND generation=$3 AND lease_token=$4 AND status='initiating'`,
      [
        snapshot.sessionId,
        snapshot.videoId,
        snapshot.generation,
        token,
        noRemoteAttempt,
      ],
    );
  }
}
