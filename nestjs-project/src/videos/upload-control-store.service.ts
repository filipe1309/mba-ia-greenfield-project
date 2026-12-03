import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import type { UploadSnapshot } from './videos.types';
import { UploadStateConflictException } from './videos.errors';
import { StorageOperationException } from '../storage/storage.service';

export interface UploadControlClaim {
  token: string;
  uploadId: string | null;
  signed: boolean;
  uncertainInitiation: boolean;
}

@Injectable()
export class UploadControlStoreService {
  constructor(private readonly db: DataSource) {}

  async claim(
    snapshot: UploadSnapshot,
    abort = false,
  ): Promise<UploadControlClaim | null> {
    return await this.db.transaction(async (manager) => {
      const [row] = await manager.query<
        {
          status: string;
          upload_id: string | null;
          lease_token: string | null;
          live: boolean;
          expired: boolean;
          signed: boolean;
        }[]
      >(
        `SELECT s.status,s.upload_id,s.lease_token,s.lease_until>clock_timestamp() AS live,
          s.expires_at<=clock_timestamp() AS expired,
          EXISTS(SELECT 1 FROM video_resource_reservations r WHERE r.upload_session_id=s.id AND r.last_signed_put_expires_at IS NOT NULL) AS signed
         FROM video_upload_sessions s JOIN videos v ON v.id=s.video_id AND v.generation=s.generation
         WHERE s.id=$1 AND s.video_id=$2 AND s.generation=$3 AND v.status='draft' FOR UPDATE OF s`,
        [snapshot.sessionId, snapshot.videoId, snapshot.generation],
      );
      if (!row) throw new UploadStateConflictException();
      if (abort && ['aborted', 'expired'].includes(row.status)) return null;
      if (row.live) throw new StorageOperationException();
      if (
        abort
          ? !['initiating', 'uploading', 'aborting'].includes(row.status)
          : row.status !== 'uploading' || row.expired
      )
        throw new UploadStateConflictException();
      const token = randomUUID();
      await manager.query(
        `UPDATE video_upload_sessions SET status=CASE WHEN $3 THEN 'aborting' ELSE status END,
          lease_token=$2,lease_until=clock_timestamp()+interval '60 seconds',updated_at=clock_timestamp() WHERE id=$1`,
        [snapshot.sessionId, token, abort],
      );
      return {
        token,
        uploadId: row.upload_id,
        signed: row.signed,
        uncertainInitiation: row.upload_id === null && row.lease_token !== null,
      };
    });
  }

  async finish(
    snapshot: UploadSnapshot,
    token: string,
    abort = false,
  ): Promise<void> {
    const [, count] = await this.db.query<[unknown[], number]>(
      `UPDATE video_upload_sessions s SET status=CASE WHEN $4 THEN CASE WHEN expires_at<=clock_timestamp() THEN 'expired' ELSE 'aborted' END ELSE status END,
         lease_token=NULL,lease_until=NULL,updated_at=clock_timestamp()
       WHERE s.id=$1 AND s.video_id=$2 AND s.lease_token=$3 AND s.lease_until>clock_timestamp()
         AND s.generation=$5 AND s.status=CASE WHEN $4 THEN 'aborting' ELSE 'uploading' END
         AND ($4 OR s.expires_at>clock_timestamp())
         AND EXISTS(SELECT 1 FROM videos v WHERE v.id=s.video_id AND v.generation=s.generation AND v.status='draft')`,
      [snapshot.sessionId, snapshot.videoId, token, abort, snapshot.generation],
    );
    if (count !== 1) throw new UploadStateConflictException();
  }

  async defer(snapshot: UploadSnapshot, token: string): Promise<void> {
    // Keep the token as durable uncertainty after ambiguous I/O.
    await this.db.query(
      'UPDATE video_upload_sessions SET lease_until=NULL WHERE id=$1 AND lease_token=$2',
      [snapshot.sessionId, token],
    );
  }
}
