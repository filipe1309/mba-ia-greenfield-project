import type { ExecutionClaim } from './processing-execution-store.service';
import {
  parseProcessingJob,
  ProcessingFenceError,
} from '../processing/processing-job';

/** Durable identity is the canonical payload + monotonic fence + attempt.
 * No additional execution UUID, relay token or persisted receipt is required. */
export function snapshotExecution(input: ExecutionClaim): ExecutionClaim {
  if (
    !input ||
    typeof input.fence !== 'string' ||
    !/^[1-9][0-9]{0,18}$/.test(input.fence) ||
    BigInt(input.fence) > 9_223_372_036_854_775_807n ||
    !Number.isSafeInteger(input.attempt) ||
    input.attempt < 1 ||
    input.attempt > 5
  )
    throw new ProcessingFenceError();
  return Object.freeze({
    payload: Object.freeze(parseProcessingJob(input.payload)),
    fence: input.fence,
    attempt: input.attempt,
  });
}

export function sameExecution(
  left: ExecutionClaim,
  right: ExecutionClaim,
): boolean {
  return (
    left.fence === right.fence &&
    left.attempt === right.attempt &&
    left.payload.version === right.payload.version &&
    left.payload.videoId === right.payload.videoId &&
    left.payload.outboxId === right.payload.outboxId &&
    left.payload.generation === right.payload.generation &&
    left.payload.originalKey === right.payload.originalKey
  );
}
