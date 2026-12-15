import { Injectable, type OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { LeanProcessingFinalizerService } from '../videos/lean-processing-finalizer.service';
import type { ProcessingPayload } from '../videos/entities/processing-outbox.entity';
import type { ExecutionClaim } from '../videos/processing-execution-store.service';
import { snapshotExecution } from '../videos/processing-execution-identity';
import { LeanMediaIo } from './lean-media-io';
import {
  LeanMediaTools,
  UnsupportedLeanMedia,
  type LeanWorkspace,
} from './lean-media-tools';
import { parseProcessingJob, ProcessingFenceError } from './processing-job';
import {
  MediaProcessingFailure,
  type MediaProcessor,
  type ProcessingPermit,
} from './processing-media';

interface Attempt {
  payload: ProcessingPayload;
  workspace: LeanWorkspace;
  controller: AbortController;
  task?: Promise<void>;
  closing?: Promise<void>;
  used: boolean;
}

/** One production pipeline. DB leases/fences remain owned by the consumer;
 * unique local/remote attempt names prevent stale jobs overwriting winners.
 * No durable writer registry, fabricated receipts or qualification flag. */
@Injectable()
export class LeanMediaProcessor implements MediaProcessor, OnModuleInit {
  private readonly permits = new WeakMap<ProcessingPermit, Attempt>();
  private active?: Attempt;
  private admission?: Promise<ProcessingPermit>;
  private stopping = false;
  constructor(
    private readonly io: LeanMediaIo,
    private readonly tools: LeanMediaTools,
    private readonly finalizer: LeanProcessingFinalizerService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.io.prepareStorage();
  }

  async admit(input: ProcessingPayload): Promise<ProcessingPermit | null> {
    if (this.stopping || this.active || this.admission) return null;
    const payload = parseProcessingJob(input);
    this.admission = this.stage(payload);
    try {
      return await this.admission;
    } catch {
      throw new Error('Processing admission unavailable');
    } finally {
      this.admission = undefined;
    }
  }

  private async stage(payload: ProcessingPayload): Promise<ProcessingPermit> {
    const workspace = await this.io.admit(payload);
    const attempt: Attempt = {
      payload,
      workspace,
      controller: new AbortController(),
      used: false,
    };
    this.active = attempt;
    const permit = Object.freeze({
      close: async () => {
        await this.close(attempt);
      },
    });
    this.permits.set(permit, attempt);
    if (this.stopping) {
      await this.close(attempt);
      throw new Error('Worker stopping');
    }
    return permit;
  }

  async execute(
    value: ExecutionClaim,
    permit: ProcessingPermit,
    signal: AbortSignal,
  ): Promise<void> {
    const claim = snapshotExecution(value);
    const attempt = this.permits.get(permit);
    if (
      !attempt ||
      attempt !== this.active ||
      attempt.used ||
      attempt.closing ||
      this.stopping ||
      JSON.stringify(claim.payload) !== JSON.stringify(attempt.payload)
    )
      throw new ProcessingFenceError();
    attempt.used = true;
    const abort = () => attempt.controller.abort();
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
    attempt.task = this.processAttempt(attempt, claim);
    try {
      await attempt.task;
    } finally {
      signal.removeEventListener('abort', abort);
    }
  }

  private async processAttempt(
    attempt: Attempt,
    claim: ExecutionClaim,
  ): Promise<void> {
    const deadline = AbortSignal.timeout(86_400_000);
    const signal = AbortSignal.any([attempt.controller.signal, deadline]);
    const workspace = attempt.workspace;
    const guard = {
      check: async (current: AbortSignal) => {
        await this.io.check(current);
      },
    };
    let candidate: Parameters<LeanProcessingFinalizerService['finalize']>[0];
    try {
      await guard.check(signal);
      const sha256 = await this.io.download(claim.payload, workspace, signal);
      signal.throwIfAborted();
      const media = await this.tools.process(workspace, signal, guard);
      const prefix = `processed/${claim.payload.videoId}/g${claim.payload.generation}/f${claim.fence}/a${claim.attempt}/${randomUUID()}`;
      const playbackKey = `${prefix}/playback.mp4`;
      const thumbnailKey = `${prefix}/thumbnail.jpg`;
      await this.io.upload(
        workspace.cwd,
        'playback.mp4',
        playbackKey,
        media.playbackBytes,
        signal,
      );
      await this.io.upload(
        workspace.cwd,
        'thumbnail-fallback.jpg',
        thumbnailKey,
        media.thumbnailBytes,
        signal,
      );
      signal.throwIfAborted();
      candidate = {
        claim,
        originalBytes: workspace.inputBytes,
        sha256,
        playbackKey,
        thumbnailKey,
        playbackBytes: media.playbackBytes,
        thumbnailBytes: media.thumbnailBytes,
        metadata: media.metadata,
      };
    } catch (error) {
      // All child/stream operations join before rejection. DB commit ambiguity
      // is intentionally OUTSIDE this classification so it cannot mark failed.
      throw new MediaProcessingFailure(
        error instanceof UnsupportedLeanMedia
          ? 'MEDIA_UNSUPPORTED'
          : 'PROCESSING_TRANSIENT',
        error instanceof UnsupportedLeanMedia,
      );
    }
    await this.finalizer.finalize(candidate);
  }

  private async close(attempt: Attempt): Promise<void> {
    attempt.closing ??= this.dispose(attempt);
    await attempt.closing;
  }

  private async dispose(attempt: Attempt): Promise<void> {
    attempt.controller.abort();
    if (attempt.task) await Promise.allSettled([attempt.task]);
    await this.io.remove(attempt.workspace);
    if (this.active === attempt) this.active = undefined;
  }

  async cancel(): Promise<void> {
    this.stopping = true;
    this.active?.controller.abort();
    if (this.admission) await Promise.allSettled([this.admission]);
    if (this.active) await this.close(this.active);
  }
}
