import { randomUUID } from 'node:crypto';
import { basename } from 'node:path';
import { PHASE03_DEFAULTS } from '../config/phase03.constants';
import type { MediaCore } from '../media/media-core';
import type { MediaIoGuard } from '../media/media-process';
import type { WorkerSourceTransfer } from '../storage/worker-source-transfer';
import type { WorkerArtifactUpload } from '../storage/worker-artifact-upload';
import type { WorkerStorageTransport } from '../storage/worker-storage-transport';
import type { StorageService } from '../storage/storage.service';
import type { ProcessingPayload } from '../videos/entities/processing-outbox.entity';
import type { ExecutionClaim } from '../videos/processing-execution-store.service';
import { snapshotExecution } from '../videos/processing-execution-identity';
import type { ProcessingFinalizerService } from '../videos/processing-finalizer.service';
import type { ProcessingWriterRegistryService } from '../videos/processing-writer-registry.service';
import {
  DurableProcessingPermit,
  type DurableProcessingRegistry,
} from './durable-processing-permit';
import { parseProcessingJob, ProcessingFenceError } from './processing-job';
import type { MediaProcessor, ProcessingPermit } from './processing-media';
import type { ProcessingOutputEnvelope } from './processing-output-envelope';
import type { ProcessingProjectionInput } from './processing-resource-projection';
import type { ResourceTarget } from './resource-admission.types';
import type { WorkerMediaWorkspace } from './worker-media-workspace';

export interface WorkerMediaOptions {
  readonly bucket: string;
  readonly scratch: ResourceTarget;
  readonly storage: ResourceTarget;
  readonly allocation: ProcessingProjectionInput['allocation'];
}

export interface WorkerMediaDependencies {
  readonly registry: DurableProcessingRegistry &
    Pick<ProcessingWriterRegistryService, 'stage'>;
  readonly head: Pick<StorageService, 'headObject'>;
  readonly envelope: ProcessingOutputEnvelope;
  readonly workspace: Pick<WorkerMediaWorkspace, 'create'>;
  readonly source: Pick<WorkerSourceTransfer, 'download'>;
  readonly core: {
    create(permit: DurableProcessingPermit): Pick<MediaCore, 'normalize'>;
  };
  readonly upload: Pick<WorkerArtifactUpload, 'upload'>;
  readonly transport: Pick<WorkerStorageTransport, 'observe'>;
  readonly finalizer: Pick<ProcessingFinalizerService, 'finalize'>;
  readonly guard: MediaIoGuard;
  readonly options: WorkerMediaOptions;
}

interface Attempt {
  readonly permit: DurableProcessingPermit;
  readonly payload: ProcessingPayload;
  task?: Promise<void>;
  used: boolean;
  closed: boolean;
}

/** Actual pipeline, not operational qualification. No client-supplied path,
 * receipts, keys, envelope or claim promotion. All failures remain UNKNOWN
 * (not MediaProcessingFailure): even a settled SDK call cannot prove native
 * source transport close. Thus consumer cannot write failed before proof.
 * No cleanup/release at all; conservative retained files/ledger need a future
 * independently qualified reconciler. Default composition stays disabled. */
export class WorkerMediaProcessor implements MediaProcessor {
  private readonly attempts = new WeakMap<ProcessingPermit, Attempt>();
  private readonly owned = new Set<Attempt>();
  private readonly admissions = new Set<Promise<ProcessingPermit | null>>();
  private stopping = false;

  constructor(private readonly deps: WorkerMediaDependencies) {}

  async admit(input: ProcessingPayload): Promise<ProcessingPermit | null> {
    if (this.stopping || this.owned.size || this.admissions.size)
      throw new ProcessingFenceError();
    const payload = parseProcessingJob(input);
    const operation = this.stage(payload);
    this.admissions.add(operation);
    try {
      return await operation;
    } finally {
      this.admissions.delete(operation);
    }
  }

  private async stage(payload: ProcessingPayload): Promise<ProcessingPermit> {
    const head = await this.deps.head.headObject(payload.originalKey);
    if (
      this.stopping ||
      head.key !== payload.originalKey ||
      !Number.isSafeInteger(head.size) ||
      head.size <= 0 ||
      head.metadata['video-id'] !== payload.videoId ||
      head.metadata.generation !== String(payload.generation) ||
      head.metadata['declared-size'] !== String(head.size)
    )
      throw new ProcessingFenceError();
    const bytes = BigInt(head.size);
    // CURRENT REAL POLICY THROWS a concrete decision here. Never smuggle the
    // remux estimate into an encode pipeline. Fakes may supply an envelope in
    // orchestration tests, but no production caller bypasses the policy gate.
    const outputEnvelopeBytes = this.deps.envelope.estimate(bytes);
    const { scratch, storage, allocation, bucket } = this.deps.options;
    const handle = await this.deps.registry.stage({
      payload,
      attemptId: randomUUID(),
      workspace: {
        root: scratch.path,
        uid: scratch.expectedUid,
        device: scratch.expectedDevice,
      },
      source: {
        bucket,
        key: head.key,
        etag: head.etag,
        bytes: bytes.toString(),
        metadata: {
          'video-id': payload.videoId,
          'session-id': head.metadata['session-id'],
          generation: String(payload.generation),
          'declared-size': bytes.toString(),
        },
      },
      projection: {
        inputBytes: bytes,
        outputEnvelopeBytes,
        jpegCeilingBytes: BigInt(PHASE03_DEFAULTS.thumbnailMaxBytes),
        allocation,
        fixture: null,
        scratch,
        storage,
      },
    });
    const attempt: Attempt = {
      payload,
      used: false,
      closed: false,
      permit: new DurableProcessingPermit(
        this.deps.registry,
        handle,
        this.deps.transport,
        this.deps.guard,
      ),
    };
    this.owned.add(attempt);
    const permit: ProcessingPermit = Object.freeze({
      close: async () => {
        await this.closeAttempt(attempt);
      },
    });
    this.attempts.set(permit, attempt);
    attempt.permit.startHeartbeat();
    if (this.stopping) {
      await this.closeAttempt(attempt);
      throw new ProcessingFenceError();
    }
    return permit;
  }

  async execute(
    value: ExecutionClaim,
    permit: ProcessingPermit,
    signal: AbortSignal,
  ): Promise<void> {
    const claim = snapshotExecution(value);
    const attempt = this.attempts.get(permit);
    if (
      this.stopping ||
      !attempt ||
      attempt.used ||
      attempt.closed ||
      signal.aborted ||
      Object.entries(attempt.payload).some(
        ([key, entry]) =>
          claim.payload[key as keyof ProcessingPayload] !== entry,
      )
    ) {
      throw new ProcessingFenceError();
    }
    attempt.used = true;
    const abort = () => attempt.permit.controller.abort();
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
    const task = this.executeAttempt(claim, attempt);
    attempt.task = task;
    try {
      await task;
    } finally {
      signal.removeEventListener('abort', abort);
    }
  }

  private async executeAttempt(
    claim: ExecutionClaim,
    attempt: Attempt,
  ): Promise<void> {
    const owner = attempt.permit;
    const signal = owner.controller.signal;
    try {
      await owner.bind(claim);
      await owner.check(signal);
      await this.deps.workspace.create(owner.binding.workspace);
      await owner.check(signal);
      const { source: original, workspace, limits, attemptId } = owner.binding;
      const source = await this.deps.source.download(
        {
          execution: claim,
          cwd: workspace.cwd,
          key: original.key,
          etag: original.etag,
          metadata: original.metadata,
          expectedBytes: BigInt(original.bytes),
          reservedBytes: BigInt(limits.input),
          signal,
          deadline: Date.now() + PHASE03_DEFAULTS.minimumDeadlineSeconds * 1000,
        },
        owner.source,
      );
      await owner.check(signal);
      const media = await this.deps.core.create(owner).normalize(
        {
          source,
          permit: owner.source,
          claim,
          outputAllocation: {
            mp4Bytes: BigInt(limits.mp4),
            jpegBytes: BigInt(limits.jpeg),
          },
        },
        owner,
        signal,
      );
      await owner.check(signal);
      const common = {
        execution: claim,
        cwd: workspace.cwd,
        videoId: claim.payload.videoId,
        sessionId: original.metadata['session-id'],
        generation: claim.payload.generation,
        fence: claim.fence,
        attemptId,
        signal,
      };
      const playback = await this.deps.upload.upload(
        {
          ...common,
          artifact: 'playback',
          expectedBytes: media.playbackSize,
          reservedBytes: BigInt(limits.mp4),
          identity: media.playback.identity,
          deadline: Date.now() + PHASE03_DEFAULTS.minimumDeadlineSeconds * 1000,
        },
        owner.artifact,
      );
      await owner.check(signal);
      const name = basename(media.thumbnailPath);
      if (name !== 'thumbnail.jpg' && name !== 'thumbnail-fallback.jpg')
        throw new ProcessingFenceError();
      const thumbnail = await this.deps.upload.upload(
        {
          ...common,
          artifact:
            name === 'thumbnail.jpg' ? 'thumbnail' : 'thumbnail-fallback',
          expectedBytes: media.thumbnailSize,
          reservedBytes: BigInt(limits.jpeg),
          identity: media.thumbnail.identity,
          deadline: Date.now() + PHASE03_DEFAULTS.minimumDeadlineSeconds * 1000,
        },
        owner.artifact,
      );
      // No registry renewal can race past finalizer making the outbox terminal.
      await owner.stopHeartbeat();
      await owner.check(signal);
      await this.deps.finalizer.finalize({
        claim,
        media,
        source,
        playback,
        thumbnail,
        sourcePermit: owner.source,
        artifactPermit: owner.artifact,
      });
    } finally {
      // All primitive calls are awaited; never classify a failure or cleanup
      // based on timers. Native/DB close blocked => this task stays owned.
      await owner.stopHeartbeat();
    }
  }

  private async closeAttempt(attempt: Attempt): Promise<void> {
    attempt.closed = true;
    attempt.permit.controller.abort();
    if (attempt.task) await Promise.allSettled([attempt.task]);
    await attempt.permit.close();
    if (!attempt.permit.knownClosed)
      throw new Error(
        'Worker media ownership remains uncertain; full allocation retained',
      );
    this.owned.delete(attempt);
  }

  async cancel(): Promise<void> {
    this.stopping = true;
    for (const attempt of this.owned) attempt.permit.controller.abort();
    // Admissions can still acquire a late durable handle. stage notices stop,
    // joins its owner and retains the ledger; no late resources escape.
    await Promise.allSettled([...this.admissions]);
    const closures = await Promise.allSettled(
      [...this.owned].map(async (attempt) => {
        await this.closeAttempt(attempt);
      }),
    );
    if (closures.some((outcome) => outcome.status === 'rejected'))
      throw new Error(
        'Worker media ownership remains uncertain; full allocation retained',
      );
  }
}
