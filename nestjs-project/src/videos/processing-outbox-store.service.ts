import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import type { ProcessingPayload } from './entities/processing-outbox.entity';
import {
  parseProcessingJob,
  ProcessingFenceError,
} from '../processing/processing-job';
import { PHASE03_DEFAULTS as defaults } from '../config/phase03.constants';

export interface OutboxClaim {
  payload: ProcessingPayload;
  token: string;
}

@Injectable()
export class ProcessingOutboxStoreService {
  constructor(private readonly db: DataSource) {}

  async claim(): Promise<OutboxClaim | null> {
    return await this.db.transaction(async (manager) => {
      await manager.query("SET LOCAL lock_timeout='2s'");
      await manager.query("SET LOCAL statement_timeout='5s'");
      const [row] = await manager.query<
        {
          id: string;
          video_id: string;
          generation: number;
          original_key: string;
          payload: unknown;
        }[]
      >(
        `SELECT o.id,o.video_id,o.generation,o.payload,v.original_key
         FROM video_processing_outbox o JOIN videos v ON v.id=o.video_id AND v.generation=o.generation
         WHERE o.terminal_at IS NULL AND o.available_at<=clock_timestamp()
           AND o.next_attempt_at<=clock_timestamp() AND v.status IN ('processing','failed')
           AND (o.lease_until IS NULL OR o.lease_until<=clock_timestamp())
           AND (v.lease_until IS NULL OR v.lease_until<=clock_timestamp())
         ORDER BY o.available_at,o.id LIMIT 1 FOR UPDATE OF o SKIP LOCKED`,
      );
      if (!row) return null;
      const payload = parseProcessingJob(row.payload);
      if (
        payload.outboxId !== row.id ||
        payload.videoId !== row.video_id ||
        payload.generation !== row.generation ||
        payload.originalKey !== row.original_key
      )
        throw new ProcessingFenceError();
      const token = randomUUID();
      await manager.query(
        `UPDATE video_processing_outbox SET lease_token=$2,
          lease_until=clock_timestamp()+make_interval(secs=>$3),publish_attempts=publish_attempts+1,
          updated_at=clock_timestamp() WHERE id=$1`,
        [row.id, token, defaults.leaseSeconds],
      );
      return { payload, token };
    });
  }

  async heartbeat(claim: OutboxClaim): Promise<void> {
    const [, count] = await this.db.query<[unknown[], number]>(
      `UPDATE video_processing_outbox SET lease_until=clock_timestamp()+make_interval(secs=>$3),updated_at=clock_timestamp()
      WHERE id=$1 AND lease_token=$2 AND lease_until>clock_timestamp()`,
      [claim.payload.outboxId, claim.token, defaults.leaseSeconds],
    );
    if (count !== 1) throw new ProcessingFenceError();
  }

  async dispatched(claim: OutboxClaim): Promise<void> {
    const [, count] = await this.db.query<[unknown[], number]>(
      `UPDATE video_processing_outbox SET dispatched_at=clock_timestamp(),lease_token=NULL,lease_until=NULL,
        available_at=clock_timestamp()+make_interval(secs=>$3),updated_at=clock_timestamp()
      WHERE id=$1 AND lease_token=$2 AND lease_until>clock_timestamp()`,
      [claim.payload.outboxId, claim.token, defaults.reconcileSeconds],
    );
    if (count !== 1) throw new ProcessingFenceError();
  }

  async defer(claim: OutboxClaim): Promise<void> {
    // Transport retry does not consume/reset executions or mutate reservations.
    const [, count] = await this.db.query<[unknown[], number]>(
      `UPDATE video_processing_outbox SET lease_token=NULL,lease_until=NULL,
        available_at=clock_timestamp()+make_interval(secs=>$3),updated_at=clock_timestamp()
      WHERE id=$1 AND lease_token=$2 AND lease_until>clock_timestamp()`,
      [claim.payload.outboxId, claim.token, defaults.reconcileSeconds],
    );
    if (count !== 1) throw new ProcessingFenceError();
  }
}
