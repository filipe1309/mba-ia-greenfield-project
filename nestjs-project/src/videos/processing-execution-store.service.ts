import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import type { ProcessingPayload } from './entities/processing-outbox.entity';
import {
  parseProcessingJob,
  ProcessingFenceError,
} from '../processing/processing-job';
import { PHASE03_DEFAULTS as defaults } from '../config/phase03.constants';

export interface ExecutionClaim {
  payload: ProcessingPayload;
  fence: string;
  attempt: number;
}
export type ProcessingFailureCode =
  | 'PROCESSING_TRANSIENT'
  | 'MEDIA_UNSUPPORTED'
  | 'PROCESSING_EXHAUSTED';
export type ExecutionPreflight =
  | 'invalid'
  | 'terminal'
  | 'exhausted'
  | 'stale'
  | 'not-due'
  | 'runnable';

// Videos owns all video/outbox transitions. Authenticated media success is
// delegated to ProcessingFinalizerService, never a generic ready setter.
@Injectable()
export class ProcessingExecutionStoreService {
  constructor(private readonly db: DataSource) {}

  async preflight(input: ProcessingPayload): Promise<ExecutionPreflight> {
    const payload = parseProcessingJob(input);
    return await this.db.transaction(async (manager) => {
      await this.limits(manager);
      // Same lock order as claim/fail. No attempt, lease or permit consumed.
      const [video] = await manager.query<
        { live: boolean | null; status: string }[]
      >(
        `SELECT lease_until>clock_timestamp() AS live,status FROM videos
         WHERE id=$1 AND generation=$2 AND original_key=$3 FOR UPDATE`,
        [payload.videoId, payload.generation, payload.originalKey],
      );
      const [row] = await manager.query<
        { execution_attempts: number; terminal_at: Date | null; due: boolean }[]
      >(
        `SELECT execution_attempts,terminal_at,next_attempt_at<=clock_timestamp() AS due
         FROM video_processing_outbox WHERE id=$1 AND video_id=$2 AND generation=$3
           AND payload=$4::jsonb FOR UPDATE`,
        [
          payload.outboxId,
          payload.videoId,
          payload.generation,
          JSON.stringify(payload),
        ],
      );
      if (!video || !row) return 'invalid';
      if (row.terminal_at) {
        if (!['ready', 'failed'].includes(video.status))
          throw new ProcessingFenceError();
        return 'terminal';
      }
      if (video.live || !['processing', 'failed'].includes(video.status))
        return 'stale';
      if (row.execution_attempts >= defaults.executionAttempts) {
        await this.exhaust(manager, payload);
        return 'exhausted';
      }
      return row.due ? 'runnable' : 'not-due';
    });
  }

  async claim(input: ProcessingPayload): Promise<ExecutionClaim | null> {
    const payload = parseProcessingJob(input);
    return await this.db.transaction(async (manager) => {
      await this.limits(manager);
      // Consistent video -> outbox ordering with all execution transitions.
      const [video] = await manager.query<
        { processing_fence: string; live: boolean | null; status: string }[]
      >(
        `SELECT processing_fence,lease_until>clock_timestamp() AS live,status FROM videos
         WHERE id=$1 AND generation=$2 AND original_key=$3 FOR UPDATE`,
        [payload.videoId, payload.generation, payload.originalKey],
      );
      if (
        !video ||
        video.live ||
        !['processing', 'failed'].includes(video.status)
      )
        return null;
      const [row] = await manager.query<
        { execution_attempts: number; due: boolean }[]
      >(
        `SELECT execution_attempts,next_attempt_at<=clock_timestamp() AS due FROM video_processing_outbox
         WHERE id=$1 AND video_id=$2 AND generation=$3 AND payload=$4::jsonb
           AND terminal_at IS NULL FOR UPDATE`,
        [
          payload.outboxId,
          payload.videoId,
          payload.generation,
          JSON.stringify(payload),
        ],
      );
      if (!row) return null;
      if (row.execution_attempts >= defaults.executionAttempts) {
        // The fifth process may have crashed without writing failure. Fence it
        // before recording terminal exhaustion; lease expiry is NOT quiescence.
        await this.exhaust(manager, payload);
        return null;
      }
      if (!row.due) return null;
      const fence = (BigInt(video.processing_fence) + 1n).toString();
      await manager.query(
        `UPDATE videos SET status='processing',failure_code=NULL,processing_fence=$2,
        lease_until=clock_timestamp()+make_interval(secs=>$3),updated_at=clock_timestamp() WHERE id=$1`,
        [payload.videoId, fence, defaults.leaseSeconds],
      );
      await manager.query(
        `UPDATE video_processing_outbox SET execution_attempts=execution_attempts+1,
        updated_at=clock_timestamp() WHERE id=$1`,
        [payload.outboxId],
      );
      return { payload, fence, attempt: row.execution_attempts + 1 };
    });
  }

  async heartbeat(claim: ExecutionClaim): Promise<void> {
    const [, count] = await this.db.query<[unknown[], number]>(
      `UPDATE videos v SET lease_until=clock_timestamp()+make_interval(secs=>$5),updated_at=clock_timestamp()
       WHERE v.id=$1 AND v.generation=$2 AND v.processing_fence=$3 AND v.original_key=$4
         AND v.status='processing' AND v.lease_until>clock_timestamp()
         AND EXISTS(SELECT 1 FROM video_processing_outbox o WHERE o.id=$6 AND o.video_id=v.id
           AND o.generation=v.generation AND o.terminal_at IS NULL)`,
      [
        claim.payload.videoId,
        claim.payload.generation,
        claim.fence,
        claim.payload.originalKey,
        defaults.leaseSeconds,
        claim.payload.outboxId,
      ],
    );
    // A media commit may win the race with a final in-flight renewal. Only the
    // same terminal fence is harmless; stale/expired nonterminal still throws.
    if (count !== 1) await this.assertAcknowledged(claim);
  }

  async fail(
    claim: ExecutionClaim,
    code: ProcessingFailureCode,
    permanent: boolean,
  ): Promise<void> {
    if (
      ![
        'PROCESSING_TRANSIENT',
        'MEDIA_UNSUPPORTED',
        'PROCESSING_EXHAUSTED',
      ].includes(code)
    )
      throw new ProcessingFenceError();
    await this.db.transaction(async (manager) => {
      await this.limits(manager);
      const [row] = await manager.query<{ id: string }[]>(
        `SELECT id FROM videos WHERE id=$1 AND generation=$2 AND processing_fence=$3 AND original_key=$4
         AND status='processing' AND lease_until>clock_timestamp() FOR UPDATE`,
        [
          claim.payload.videoId,
          claim.payload.generation,
          claim.fence,
          claim.payload.originalKey,
        ],
      );
      if (!row) throw new ProcessingFenceError();
      const terminal = permanent || claim.attempt >= defaults.executionAttempts;
      const delay =
        defaults.retryDelayMs *
        2 ** (claim.attempt - 1) *
        (1 - Math.random() * defaults.retryJitter);
      const [, count] = await manager.query<[unknown[], number]>(
        `UPDATE video_processing_outbox SET terminal_at=CASE WHEN $3 THEN clock_timestamp() ELSE NULL END,
          next_attempt_at=clock_timestamp()+($4::double precision*interval '1 millisecond'),
          available_at=clock_timestamp()+($4::double precision*interval '1 millisecond'),updated_at=clock_timestamp()
         WHERE id=$1 AND execution_attempts=$2 AND terminal_at IS NULL AND video_id=$5 AND generation=$6`,
        [
          claim.payload.outboxId,
          claim.attempt,
          terminal,
          delay,
          claim.payload.videoId,
          claim.payload.generation,
        ],
      );
      if (count !== 1) throw new ProcessingFenceError();
      await manager.query(
        `UPDATE videos SET status='failed',failure_code=$2,lease_until=NULL,
        updated_at=clock_timestamp() WHERE id=$1`,
        [
          claim.payload.videoId,
          terminal && !permanent ? 'PROCESSING_EXHAUSTED' : code,
        ],
      );
    });
  }

  async assertAcknowledged(claim: ExecutionClaim): Promise<void> {
    const [row] = await this.db.query<{ id: string }[]>(
      `SELECT v.id FROM videos v JOIN video_processing_outbox o ON o.video_id=v.id AND o.generation=v.generation
       WHERE v.id=$1 AND v.generation=$2 AND v.processing_fence=$3 AND v.original_key=$4 AND o.id=$5
         AND o.terminal_at IS NOT NULL AND v.status IN ('ready','failed')`,
      [
        claim.payload.videoId,
        claim.payload.generation,
        claim.fence,
        claim.payload.originalKey,
        claim.payload.outboxId,
      ],
    );
    if (!row) throw new ProcessingFenceError();
  }

  private async limits(manager: EntityManager): Promise<void> {
    await manager.query("SET LOCAL lock_timeout='2s'");
    await manager.query("SET LOCAL statement_timeout='5s'");
  }

  private async exhaust(
    manager: EntityManager,
    payload: ProcessingPayload,
  ): Promise<void> {
    // Both rows are locked and fully bound by the caller. Fencing is logical
    // exclusion only; no reservation release or physical-quiescence claim.
    await manager.query(
      `UPDATE videos SET status='failed',failure_code='PROCESSING_EXHAUSTED',
      processing_fence=processing_fence+1,lease_until=NULL,updated_at=clock_timestamp() WHERE id=$1`,
      [payload.videoId],
    );
    await manager.query(
      `UPDATE video_processing_outbox SET terminal_at=clock_timestamp(),
      updated_at=clock_timestamp() WHERE id=$1`,
      [payload.outboxId],
    );
  }
}
