import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DataSource, type EntityManager } from 'typeorm';
import type { UploadManifestPart } from './entities/upload-session.entity';
import type { ProcessingPayload } from './entities/processing-outbox.entity';
import type { UploadSnapshot } from './videos.types';
import {
  UploadManifestConflictException,
  UploadStateConflictException,
} from './videos.errors';
import { StorageOperationException } from '../storage/storage.service';

export interface UploadCompletionResult {
  videoId: string;
  sessionId: string;
  status: UploadSnapshot['status'];
  videoStatus: UploadSnapshot['videoStatus'];
}
export interface CompletionClaim {
  token: string | null;
  uploadId: string | null;
  recovering: boolean;
  status: UploadSnapshot['status'];
  videoStatus: UploadSnapshot['videoStatus'];
}
export interface CompletionReconciliationClaim {
  snapshot: UploadSnapshot;
  token: string;
  parts: UploadManifestPart[];
}
interface CompletionRow {
  status: UploadSnapshot['status'];
  video_status: UploadSnapshot['videoStatus'];
  upload_id: string | null;
  manifest: UploadManifestPart[] | null;
  live: boolean | null;
  expired: boolean;
}

// Persistence belongs to videos: session/video/outbox transitions share exactly
// one manager. No broker, storage I/O or resource-reservation mutation here.
@Injectable()
export class UploadCompletionStoreService {
  constructor(private readonly db: DataSource) {}

  async claimNextReconciliation(
    excludedSessionIds: readonly string[],
  ): Promise<CompletionReconciliationClaim | null> {
    // One row per transaction, at most ten exclusions from a finite cycle.
    // Logical lease expiry permits fencing, NEVER remote quiescence/re-send.
    if (excludedSessionIds.length > 10)
      throw new RangeError('Completion reconciliation batch exceeded');
    return await this.db.transaction(async (manager) => {
      await this.limits(manager);
      const [row] = await manager.query<
        (UploadSnapshot & { manifest: UploadManifestPart[] })[]
      >(
        `SELECT s.id AS "sessionId",s.video_id AS "videoId",s.generation,
          v.original_key AS "originalKey",s.expected_size AS "expectedSize",
          s.part_size AS "partSize",s.part_count AS "partCount",
          s.expires_at AS "expiresAt",s.status,v.status AS "videoStatus",s.manifest
         FROM video_upload_sessions s
         JOIN videos v ON v.id=s.video_id AND v.generation=s.generation
           AND v.original_size=s.expected_size
         WHERE s.status='completing' AND s.manifest IS NOT NULL AND v.status='draft'
           AND (s.lease_until IS NULL OR s.lease_until<=clock_timestamp())
           AND NOT (s.id=ANY($1::uuid[]))
         ORDER BY s.updated_at,s.id LIMIT 1 FOR UPDATE OF v,s SKIP LOCKED`,
        [[...excludedSessionIds]],
      );
      if (!row) return null;
      const { manifest, ...snapshot } = row;
      const token = randomUUID();
      await manager.query(
        `UPDATE video_upload_sessions SET lease_token=$2,
          lease_until=clock_timestamp()+interval '60 seconds',updated_at=clock_timestamp()
         WHERE id=$1`,
        [snapshot.sessionId, token],
      );
      return { snapshot, token, parts: manifest };
    });
  }

  async claim(
    snapshot: UploadSnapshot,
    parts: readonly UploadManifestPart[],
  ): Promise<CompletionClaim> {
    return await this.db.transaction(async (manager) => {
      await this.limits(manager);
      const [row] = await manager.query<CompletionRow[]>(
        `SELECT s.status,v.status AS video_status,s.upload_id,s.manifest,
          s.lease_until>clock_timestamp() AS live,
          s.expires_at<=clock_timestamp() AS expired
         FROM video_upload_sessions s JOIN videos v ON v.id=s.video_id AND v.generation=s.generation
         WHERE s.id=$1 AND s.video_id=$2 AND s.generation=$3
           AND v.original_key=$4 AND s.expected_size=$5 AND v.original_size=s.expected_size
         FOR UPDATE OF v,s`,
        this.binding(snapshot),
      );
      if (!row) throw new UploadStateConflictException();
      const recovering = ['completing', 'completed'].includes(row.status);
      if (
        recovering &&
        (!row.manifest ||
          row.manifest.length !== parts.length ||
          row.manifest.some(
            (part, i) =>
              part.partNumber !== parts[i].partNumber ||
              part.etag !== parts[i].etag,
          ))
      )
        throw new UploadManifestConflictException();
      if (
        (row.status === 'completed' &&
          ['processing', 'ready', 'failed'].includes(row.video_status)) ||
        (row.status === 'completing' &&
          row.live &&
          row.video_status === 'draft')
      ) {
        return {
          token: null,
          uploadId: null,
          recovering,
          status: row.status,
          videoStatus: row.video_status,
        };
      }
      if (
        row.video_status !== 'draft' ||
        !['uploading', 'completing'].includes(row.status) ||
        (row.status === 'uploading' && row.expired) ||
        !row.upload_id
      )
        throw new UploadStateConflictException();
      if (row.live) throw new StorageOperationException();
      const token = randomUUID();
      await manager.query(
        `UPDATE video_upload_sessions SET lease_token=$2,
          lease_until=clock_timestamp()+interval '60 seconds',updated_at=clock_timestamp()
         WHERE id=$1`,
        [snapshot.sessionId, token],
      );
      return {
        token,
        uploadId: row.upload_id,
        recovering,
        status: row.status,
        videoStatus: row.video_status,
      };
    });
  }

  async freeze(
    snapshot: UploadSnapshot,
    token: string,
    parts: readonly UploadManifestPart[],
  ): Promise<void> {
    await this.db.transaction(async (manager) => {
      await this.limits(manager);
      const [, count] = await manager.query<[unknown[], number]>(
        `UPDATE video_upload_sessions s SET status='completing',manifest=$7::jsonb,updated_at=clock_timestamp()
       WHERE s.id=$1 AND s.video_id=$2 AND s.generation=$3 AND s.expected_size=$5
         AND s.lease_token=$6 AND s.lease_until>clock_timestamp()
         AND s.status='uploading' AND s.manifest IS NULL AND s.expires_at>clock_timestamp()
         AND EXISTS(SELECT 1 FROM videos v WHERE v.id=s.video_id AND v.generation=s.generation
           AND v.original_key=$4 AND v.original_size=s.expected_size AND v.status='draft')`,
        [...this.binding(snapshot), token, JSON.stringify(parts)],
      );
      if (count !== 1) throw new UploadStateConflictException();
    });
  }

  async heartbeat(snapshot: UploadSnapshot, token: string): Promise<void> {
    await this.db.transaction(async (manager) => {
      await this.limits(manager);
      const [, count] = await manager.query<[unknown[], number]>(
        `UPDATE video_upload_sessions s SET lease_until=clock_timestamp()+interval '60 seconds',updated_at=clock_timestamp()
       WHERE s.id=$1 AND s.video_id=$2 AND s.generation=$3 AND s.expected_size=$5
         AND s.lease_token=$6 AND s.lease_until>clock_timestamp() AND s.status IN ('uploading','completing')
         AND EXISTS(SELECT 1 FROM videos v WHERE v.id=s.video_id AND v.generation=s.generation
           AND v.original_key=$4 AND v.original_size=s.expected_size AND v.status='draft')`,
        [...this.binding(snapshot), token],
      );
      if (count !== 1) throw new UploadStateConflictException();
    });
  }

  async unfreezeNotSent(
    snapshot: UploadSnapshot,
    token: string,
    parts: readonly UploadManifestPart[],
  ): Promise<void> {
    // Caller holds explicit adapter evidence of no Complete send, not a
    // timeout/HEAD absence/lease-expiry inference. Keep lease until defer so
    // signing cannot interleave with an in-flight renewal of this attempt.
    await this.db.transaction(async (manager) => {
      await this.limits(manager);
      const [, count] = await manager.query<[unknown[], number]>(
        `UPDATE video_upload_sessions s SET status='uploading',manifest=NULL,updated_at=clock_timestamp()
       WHERE s.id=$1 AND s.video_id=$2 AND s.generation=$3 AND s.expected_size=$5
         AND s.lease_token=$6 AND s.lease_until>clock_timestamp()
         AND s.status='completing' AND s.manifest=$7::jsonb
         AND EXISTS(SELECT 1 FROM videos v WHERE v.id=s.video_id AND v.generation=s.generation
           AND v.original_key=$4 AND v.original_size=s.expected_size AND v.status='draft')`,
        [...this.binding(snapshot), token, JSON.stringify(parts)],
      );
      if (count !== 1) throw new UploadStateConflictException();
    });
  }

  async finish(
    snapshot: UploadSnapshot,
    token: string,
  ): Promise<UploadCompletionResult> {
    return await this.db.transaction(async (manager) => {
      await this.limits(manager);
      const rows = await manager.query<{ id: string }[]>(
        `SELECT s.id FROM video_upload_sessions s JOIN videos v ON v.id=s.video_id AND v.generation=s.generation
         WHERE s.id=$1 AND s.video_id=$2 AND s.generation=$3 AND v.original_key=$4
           AND s.expected_size=$5 AND v.original_size=s.expected_size
           AND s.status='completing' AND s.manifest IS NOT NULL AND v.status='draft'
           AND s.lease_token=$6 AND s.lease_until>clock_timestamp() FOR UPDATE OF v,s`,
        [...this.binding(snapshot), token],
      );
      if (rows.length !== 1) throw new UploadStateConflictException();
      const outboxId = randomUUID();
      const payload: ProcessingPayload = {
        version: 1,
        outboxId,
        videoId: snapshot.videoId,
        generation: snapshot.generation,
        originalKey: snapshot.originalKey,
      };
      await manager.query(
        `UPDATE video_upload_sessions SET status='completed',lease_token=NULL,lease_until=NULL,
          updated_at=clock_timestamp() WHERE id=$1`,
        [snapshot.sessionId],
      );
      await manager.query(
        "UPDATE videos SET status='processing',updated_at=clock_timestamp() WHERE id=$1",
        [snapshot.videoId],
      );
      // Do not ignore a UNIQUE conflict: a competing/nonmatching intent must
      // roll back BOTH status changes rather than masquerade as success.
      await manager.query(
        `INSERT INTO video_processing_outbox(id,video_id,generation,payload)
         VALUES($1,$2,$3,$4::jsonb)`,
        [
          outboxId,
          snapshot.videoId,
          snapshot.generation,
          JSON.stringify(payload),
        ],
      );
      return {
        videoId: snapshot.videoId,
        sessionId: snapshot.sessionId,
        status: 'completed',
        videoStatus: 'processing',
      };
    });
  }

  async defer(snapshot: UploadSnapshot, token: string): Promise<void> {
    // Frozen manifest survives ambiguity, expiry and rollback. No release,
    // deletion, expiry-based quiescence or alteration of another lease owner.
    await this.db.transaction(async (manager) => {
      await this.limits(manager);
      await manager.query(
        `UPDATE video_upload_sessions SET lease_until=NULL,updated_at=clock_timestamp()
       WHERE id=$1 AND video_id=$2 AND generation=$3 AND lease_token=$4
         AND status IN ('uploading','completing')`,
        [snapshot.sessionId, snapshot.videoId, snapshot.generation, token],
      );
    });
  }

  private async limits(manager: EntityManager): Promise<void> {
    await manager.query("SET LOCAL lock_timeout='2s'");
    await manager.query("SET LOCAL statement_timeout='5s'");
  }

  private binding(
    snapshot: UploadSnapshot,
  ): [string, string, number, string, string] {
    return [
      snapshot.sessionId,
      snapshot.videoId,
      snapshot.generation,
      snapshot.originalKey,
      snapshot.expectedSize,
    ];
  }
}
