import { Injectable } from '@nestjs/common';
import { PHASE03_DEFAULTS as defaults } from '../config/phase03.constants';
import { withLeaseHeartbeat } from '../processing/lease-heartbeat';
import {
  StorageService,
  StorageObjectNotFoundException,
  StorageOperationException,
} from '../storage/storage.service';
import {
  UploadCompletionStoreService,
  type CompletionReconciliationClaim,
} from './upload-completion-store.service';
import { UploadStateConflictException } from './videos.errors';

export interface CompletionReconciliationSummary {
  examined: number;
  completed: number;
  retained: number;
  stale: number;
}

// No lifecycle hook: composing this provider does NOT start automation.
// A separate, qualified application context must explicitly own/await run().
@Injectable()
export class UploadCompletionReconcilerService {
  private running = false;
  private polling = false;

  constructor(
    private readonly store: UploadCompletionStoreService,
    private readonly storage: StorageService,
  ) {}

  async cycle(signal?: AbortSignal): Promise<CompletionReconciliationSummary> {
    if (this.running)
      throw new Error('Completion reconciliation cycle already running');
    this.running = true;
    const summary = { examined: 0, completed: 0, retained: 0, stale: 0 };
    const seen: string[] = [];
    try {
      while (seen.length < 10 && !signal?.aborted) {
        const claim = await this.store.claimNextReconciliation([...seen]);
        if (!claim) break;
        seen.push(claim.snapshot.sessionId);
        summary.examined++;
        try {
          const matches = await withLeaseHeartbeat(
            async () => {
              await this.store.heartbeat(claim.snapshot, claim.token);
            },
            async (leaseSignal) => {
              if (!this.validManifest(claim) || signal?.aborted) return false;
              // The ONLY remote operation is HEAD (adapter deadline 10s).
              // Expiry/absence never authorizes Complete, abort or deletion.
              const head = await this.storage.headObject(
                claim.snapshot.originalKey,
              );
              leaseSignal.throwIfAborted();
              const snapshot = claim.snapshot;
              // Same rule as frozen completion recovery. ETags are opaque:
              // part ETags cannot be combined/compared with the object ETag.
              // No final ACK ETag is durably stored in the existing schema.
              return (
                head.key === snapshot.originalKey &&
                head.size === Number(snapshot.expectedSize) &&
                typeof head.etag === 'string' &&
                head.etag.length > 0 &&
                head.metadata['video-id'] === snapshot.videoId &&
                head.metadata['session-id'] === snapshot.sessionId &&
                head.metadata.generation === String(snapshot.generation) &&
                head.metadata['declared-size'] === snapshot.expectedSize
              );
            },
          );
          // All renewals joined before terminal CAS. An expired/replaced token
          // cannot commit even if HEAD returned success after losing ownership.
          if (matches && !signal?.aborted) {
            await this.store.finish(claim.snapshot, claim.token);
            summary.completed++;
          } else {
            await this.store.defer(claim.snapshot, claim.token);
            summary.retained++;
          }
        } catch (error) {
          if (error instanceof UploadStateConflictException) {
            summary.stale++;
          } else if (
            error instanceof StorageObjectNotFoundException ||
            error instanceof StorageOperationException
          ) {
            // Only release our logical polling claim. Keep frozen manifest,
            // original, reservation and uncertain remote writer untouched.
            await this.store.defer(claim.snapshot, claim.token);
            summary.retained++;
          } else {
            // DB/implementation errors are fatal to the owner, not absence.
            // Never log raw storage keys, tokens, metadata or transport errors.
            throw error;
          }
        }
      }
      return summary;
    } finally {
      this.running = false;
    }
  }

  async run(signal: AbortSignal): Promise<void> {
    if (this.polling)
      throw new Error('Completion reconciliation polling already running');
    this.polling = true;
    try {
      while (!signal.aborted) {
        await this.cycle(signal);
        if (signal.aborted) break;
        // Serial delay AFTER settlement; never async setInterval/cycle overlap.
        await new Promise<void>((resolve) => {
          const stop = (): void => {
            clearTimeout(timer);
            signal.removeEventListener('abort', stop);
            resolve();
          };
          const timer = setTimeout(stop, defaults.reconcileSeconds * 1000);
          signal.addEventListener('abort', stop, { once: true });
          if (signal.aborted) stop();
        });
      }
    } finally {
      this.polling = false;
    }
  }

  private validManifest(claim: CompletionReconciliationClaim): boolean {
    const { parts, snapshot } = claim;
    return (
      snapshot.status === 'completing' &&
      snapshot.videoStatus === 'draft' &&
      Array.isArray(parts) &&
      parts.length >= 1 &&
      parts.length <= 150 &&
      parts.length === snapshot.partCount &&
      parts.every(
        (part, index) =>
          part &&
          part.partNumber === index + 1 &&
          typeof part.etag === 'string' &&
          part.etag.length >= 1 &&
          part.etag.length <= 256,
      )
    );
  }
}
