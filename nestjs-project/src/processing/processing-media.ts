import type { ProcessingPayload } from '../videos/entities/processing-outbox.entity';
import type {
  ExecutionClaim,
  ProcessingFailureCode,
} from '../videos/processing-execution-store.service';

export const MEDIA_PROCESSOR = Symbol('SI15_MEDIA_PROCESSOR');

// SI15 must supply a real provider, not a feature flag/noop. Admission is BEFORE
// the DB execution claim. A permit retains unresolved writers on close failure;
// closing it must never infer quiescence from a lease timeout.
export interface ProcessingPermit {
  close(): Promise<void>;
}
export interface MediaProcessor {
  admit(payload: ProcessingPayload): Promise<ProcessingPermit | null>;
  // Must revalidate/bind admission to generation/fence before I/O, honor abort,
  // fence every mutation, and commit validated media + terminal intent atomically.
  execute(
    claim: ExecutionClaim,
    permit: ProcessingPermit,
    signal: AbortSignal,
  ): Promise<void>;
  // Resolve only after all owned children/requests close; never delete originals.
  cancel(): Promise<void>;
}

export class MediaProcessingFailure extends Error {
  constructor(
    readonly code: ProcessingFailureCode,
    readonly permanent: boolean,
  ) {
    super('Media processing failed');
  }
}

export class ProcessingAttemptFailure extends Error {
  constructor(readonly permanent: boolean) {
    super(
      permanent
        ? 'Processing permanently failed'
        : 'Processing retry scheduled',
    );
  }
}
