import type { DataSource, EntityManager } from 'typeorm';
import { ProcessingFenceError } from '../processing/processing-job';
import type { ExecutionClaim } from './processing-execution-store.service';

/** Internal videos persistence helper, shared by both trusted finalizers.
 * Not a provider, HTTP API, media proof issuer or generic video status setter. */
export interface ProcessingReadyCandidate {
  readonly claim: ExecutionClaim;
  readonly playbackKey: string;
  readonly thumbnailKey: string;
  readonly playbackBytes: string;
  readonly originalBytes: string;
  readonly sha256: string;
  readonly duration: number;
  readonly metadata: string;
}

function parameters(candidate: ProcessingReadyCandidate): unknown[] {
  const { payload, fence } = candidate.claim;
  return [
    payload.videoId,
    payload.generation,
    payload.originalKey,
    fence,
    candidate.originalBytes,
    candidate.playbackKey,
    candidate.thumbnailKey,
    candidate.playbackBytes,
    candidate.duration,
    candidate.sha256,
    candidate.metadata,
  ];
}

async function limits(manager: EntityManager): Promise<void> {
  await manager.query("SET LOCAL lock_timeout='2s'");
  await manager.query("SET LOCAL statement_timeout='5s'");
}

async function matches(
  manager: EntityManager,
  candidate: ProcessingReadyCandidate,
): Promise<boolean> {
  const { payload, attempt } = candidate.claim;
  const rows = await manager.query<{ id: string }[]>(
    `SELECT v.id FROM videos v JOIN video_processing_outbox o ON o.video_id=v.id AND o.generation=v.generation
     WHERE v.id=$1 AND v.generation=$2 AND v.original_key=$3 AND v.processing_fence=$4 AND v.original_size=$5
       AND v.status='ready' AND v.playback_key=$6 AND v.thumbnail_key=$7 AND v.playback_size=$8 AND v.duration=$9
       AND v.original_sha256=$10 AND v.metadata=$11::jsonb AND v.failure_code IS NULL AND v.lease_until IS NULL
       AND o.id=$12 AND o.execution_attempts=$13 AND o.payload=$14::jsonb AND o.terminal_at IS NOT NULL`,
    [
      ...parameters(candidate),
      payload.outboxId,
      attempt,
      JSON.stringify(payload),
    ],
  );
  return rows.length === 1;
}

export async function commitProcessingReady(
  db: DataSource,
  candidate: ProcessingReadyCandidate,
): Promise<'committed' | 'replayed'> {
  const claim = candidate.claim;
  try {
    return await db.transaction(async (manager) => {
      await limits(manager);
      const [video] = await manager.query<{ status: string }[]>(
        `SELECT status FROM videos WHERE id=$1 AND generation=$2 AND original_key=$3
         AND processing_fence=$4 AND original_size=$5 FOR UPDATE`,
        [
          claim.payload.videoId,
          claim.payload.generation,
          claim.payload.originalKey,
          claim.fence,
          candidate.originalBytes,
        ],
      );
      if (!video) throw new ProcessingFenceError();
      const [outbox] = await manager.query<{ terminal_at: Date | null }[]>(
        `SELECT terminal_at FROM video_processing_outbox WHERE id=$1 AND video_id=$2 AND generation=$3
         AND payload=$4::jsonb AND execution_attempts=$5 FOR UPDATE`,
        [
          claim.payload.outboxId,
          claim.payload.videoId,
          claim.payload.generation,
          JSON.stringify(claim.payload),
          claim.attempt,
        ],
      );
      if (!outbox) throw new ProcessingFenceError();
      if (
        video.status === 'ready' &&
        outbox.terminal_at &&
        (await matches(manager, candidate))
      )
        return 'replayed';
      if (video.status !== 'processing' || outbox.terminal_at)
        throw new ProcessingFenceError();
      const [, count] = await manager.query<[unknown[], number]>(
        `UPDATE videos SET status='ready',playback_key=$6,thumbnail_key=$7,playback_size=$8,duration=$9,
         original_sha256=$10,metadata=$11::jsonb,failure_code=NULL,lease_until=NULL,updated_at=clock_timestamp()
         WHERE id=$1 AND generation=$2 AND original_key=$3 AND processing_fence=$4 AND original_size=$5
           AND status='processing' AND lease_until>clock_timestamp()
           AND EXISTS(SELECT 1 FROM video_processing_outbox WHERE id=$12 AND video_id=$1 AND generation=$2
             AND execution_attempts=$13 AND payload=$14::jsonb AND terminal_at IS NULL)`,
        [
          ...parameters(candidate),
          claim.payload.outboxId,
          claim.attempt,
          JSON.stringify(claim.payload),
        ],
      );
      if (count !== 1) throw new ProcessingFenceError();
      const [, terminalCount] = await manager.query<[unknown[], number]>(
        `UPDATE video_processing_outbox SET terminal_at=clock_timestamp(),updated_at=clock_timestamp()
         WHERE id=$1 AND video_id=$2 AND generation=$3 AND payload=$4::jsonb
           AND execution_attempts=$5 AND terminal_at IS NULL`,
        [
          claim.payload.outboxId,
          claim.payload.videoId,
          claim.payload.generation,
          JSON.stringify(claim.payload),
          claim.attempt,
        ],
      );
      if (terminalCount !== 1) throw new ProcessingFenceError();
      return 'committed';
    });
  } catch (error) {
    // ACK loss may hide a successful COMMIT. Never mark failed/delete artifacts
    // here: only an exact same-execution reread may establish success.
    let committed: boolean;
    try {
      committed = await db.transaction(async (manager) => {
        await limits(manager);
        return await matches(manager, candidate);
      });
    } catch {
      throw error;
    }
    if (committed) return 'replayed';
    throw error;
  }
}
