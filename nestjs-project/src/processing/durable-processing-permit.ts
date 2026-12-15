import { join } from 'node:path';
import { PHASE03_DEFAULTS } from '../config/phase03.constants';
import { assertMediaCommand, type MediaCommand } from '../media/media-commands';
import type { MediaFiles, MediaRunner } from '../media/media-core';
import { isMissing } from '../media/media-files';
import { MediaProcessError, type MediaIoGuard } from '../media/media-process';
import type {
  SourceTransferPermit,
  SourceTransferRequest,
  SourceWriterRegistration,
} from '../storage/worker-source-transfer';
import type {
  ArtifactUploadPermit,
  ArtifactWriterBinding,
  ArtifactWriterRegistration,
} from '../storage/worker-artifact-upload';
import type { WorkerStorageTransport } from '../storage/worker-storage-transport';
import {
  sameExecution,
  snapshotExecution,
} from '../videos/processing-execution-identity';
import type { ExecutionClaim } from '../videos/processing-execution-store.service';
import type { ProcessingWriterRole } from '../videos/processing-binding';
import type {
  ProcessingRegistryHandle,
  ProcessingWriterRegistryService,
} from '../videos/processing-writer-registry.service';
import { ProcessingFenceError } from './processing-job';

export type DurableProcessingRegistry = Pick<
  ProcessingWriterRegistryService,
  'bindExecution' | 'register' | 'bindUpload' | 'check' | 'record' | 'heartbeat'
>;

/** One serial owner of EVERY returned registry handle. Source is downloaded
 * only AFTER claim+bind, so the real source issuer creates the execution-bound
 * receipt once; no promotion, shape copying or reconstruction is necessary.
 * Retains FULL ledger forever here. close is NOT release or local cleanup. */
export class DurableProcessingPermit implements MediaIoGuard {
  readonly source: SourceTransferPermit;
  readonly artifact: ArtifactUploadPermit;
  readonly controller = new AbortController();
  private tail: Promise<unknown> = Promise.resolve();
  private poisoned = false;
  private closing = false;
  private claim?: ExecutionClaim;
  private poll?: ReturnType<typeof setTimeout>;
  private renewal?: Promise<void>;
  private renewing = false;
  private uncertain = false;
  private readonly pending = new Set<ProcessingWriterRole>();

  constructor(
    private readonly registry: DurableProcessingRegistry,
    private handle: ProcessingRegistryHandle,
    private readonly transport: Pick<WorkerStorageTransport, 'observe'>,
    private readonly resources?: MediaIoGuard,
  ) {
    this.source = Object.freeze({
      register: (request: Readonly<SourceTransferRequest>) =>
        this.registerSource(request),
    });
    this.artifact = Object.freeze({
      register: (binding: Readonly<ArtifactWriterBinding>) =>
        this.registerArtifact(binding),
    });
  }

  get binding(): ProcessingRegistryHandle['binding'] {
    return this.handle.binding;
  }
  get knownClosed(): boolean {
    return !this.uncertain && this.pending.size === 0 && !this.poisoned;
  }

  private async serial<T>(work: () => Promise<T>): Promise<T> {
    const operation = (async () => {
      await this.tail;
      if (this.closing || this.poisoned) throw new ProcessingFenceError();
      try {
        return await work();
      } catch (error) {
        this.poisoned = true;
        this.controller.abort();
        throw error;
      }
    })();
    // Install a non-rejecting join immediately. The caller still receives the
    // original rejection; later operations refuse rather than reuse old CAS.
    this.tail = Promise.allSettled([operation]);
    return await operation;
  }

  async bind(value: ExecutionClaim): Promise<void> {
    const claim = snapshotExecution(value);
    if (this.claim) throw new ProcessingFenceError();
    await this.serial(async () => {
      this.handle = await this.registry.bindExecution(this.handle, claim);
      this.claim = claim;
    });
  }

  async check(signal: AbortSignal): Promise<void> {
    if (signal.aborted || this.controller.signal.aborted)
      throw new ProcessingFenceError();
    await this.serial(async () => {
      await this.registry.check(this.handle);
    });
    if (this.resources) await this.resources.check(signal);
    if (signal.aborted || this.controller.signal.aborted)
      throw new ProcessingFenceError();
  }

  startHeartbeat(): void {
    if (this.renewing || this.closing) throw new ProcessingFenceError();
    this.renewing = true;
    const renew = async (): Promise<void> => {
      try {
        await this.serial(async () => {
          this.handle = await this.registry.heartbeat(this.handle);
        });
      } catch {
        this.controller.abort();
        this.renewing = false;
      }
      if (this.renewing)
        this.poll = setTimeout(() => {
          this.renewal = renew();
        }, PHASE03_DEFAULTS.heartbeatSeconds * 1000);
    };
    this.poll = setTimeout(() => {
      this.renewal = renew();
    }, PHASE03_DEFAULTS.heartbeatSeconds * 1000);
  }

  async stopHeartbeat(): Promise<void> {
    this.renewing = false;
    if (this.poll) clearTimeout(this.poll);
    if (this.renewal) await this.renewal;
    if (this.poll) clearTimeout(this.poll);
    await this.tail;
  }

  async close(): Promise<void> {
    await this.stopHeartbeat();
    this.closing = true;
    await this.tail;
    // Deliberately no DELETE, release, shrink, rmdir, or unknown-close upgrade.
  }

  private exactClaim(value: ExecutionClaim | undefined): void {
    if (!this.claim || !value || !sameExecution(this.claim, value))
      throw new ProcessingFenceError();
  }

  private async registerSource(
    request: Readonly<SourceTransferRequest>,
  ): Promise<SourceWriterRegistration> {
    this.exactClaim(request.execution);
    const document = this.binding;
    if (
      request.cwd !== document.workspace.cwd ||
      request.key !== document.source.key ||
      request.etag !== document.source.etag ||
      request.expectedBytes.toString() !== document.source.bytes ||
      request.reservedBytes.toString() !== document.limits.input ||
      Object.keys(request.metadata).sort().join(',') !==
        Object.keys(document.source.metadata).sort().join(',') ||
      Object.entries(document.source.metadata).some(
        ([key, value]) => request.metadata[key] !== value,
      )
    )
      throw new ProcessingFenceError();
    await this.serial(async () => {
      this.handle = await this.registry.register(this.handle, {
        role: 'source',
        path: join(request.cwd, 'input.media'),
        key: request.key,
        cap: document.limits.input,
        expectedBytes: document.source.bytes,
        identity: null,
      });
      this.pending.add('source');
    });
    return Object.freeze<SourceWriterRegistration>({
      check: async (signal: AbortSignal) => {
        await this.check(signal);
      },
      record: async (settlement) => {
        await this.serial(async () => {
          this.uncertain ||=
            !settlement.localClosed || !settlement.sourceClosed;
          this.handle = await this.registry.record(this.handle, 'source', {
            bytes: settlement.writtenBytes.toString(),
            localClosed: settlement.localClosed,
            transportClosed: settlement.sourceClosed,
            complete: settlement.complete,
            remoteUncertain: false,
            abortAcknowledged: false,
          });
          this.pending.delete('source');
        });
      },
    });
  }

  private async registerArtifact(
    value: Readonly<ArtifactWriterBinding>,
  ): Promise<ArtifactWriterRegistration> {
    this.exactClaim(value.execution);
    const document = this.binding;
    const role: ProcessingWriterRole = `remote-${value.artifact}`;
    const cap =
      value.artifact === 'playback'
        ? document.limits.mp4
        : document.limits.jpeg;
    if (
      value.bucket !== document.source.bucket ||
      value.cwd !== document.workspace.cwd ||
      value.attemptId !== document.attemptId ||
      value.sessionId !== document.source.metadata['session-id'] ||
      value.videoId !== document.payload.videoId ||
      value.generation !== document.payload.generation ||
      value.fence !== this.claim!.fence ||
      value.reservedBytes.toString() !== cap
    ) {
      throw new ProcessingFenceError();
    }
    await this.serial(async () => {
      this.handle = await this.registry.register(this.handle, {
        role,
        path: value.path,
        key: value.key,
        cap,
        expectedBytes: value.expectedBytes.toString(),
        identity: {
          dev: value.identity.dev.toString(),
          ino: value.identity.ino.toString(),
          mtimeNs: value.identity.mtimeNs.toString(),
          ctimeNs: value.identity.ctimeNs.toString(),
        },
      });
      this.pending.add(role);
    });
    return Object.freeze<ArtifactWriterRegistration>({
      check: async (signal: AbortSignal) => {
        await this.check(signal);
      },
      bindUpload: async (uploadId: string) => {
        await this.serial(async () => {
          this.handle = await this.registry.bindUpload(
            this.handle,
            role,
            uploadId,
          );
        });
      },
      observe: (command) => {
        // Must arm synchronously in the uploader's pre-send turn. No await or
        // fabricated resolved promise may replace the actual transport pair.
        if (this.closing || this.poisoned || this.controller.signal.aborted)
          return Promise.reject(new ProcessingFenceError());
        return this.transport.observe(command);
      },
      record: async (settlement) => {
        await this.serial(async () => {
          this.uncertain ||=
            !settlement.localClosed ||
            !settlement.requestsClosed ||
            settlement.remoteUncertain;
          this.handle = await this.registry.record(this.handle, role, {
            bytes: settlement.sentBytes.toString(),
            localClosed: settlement.localClosed,
            transportClosed: settlement.requestsClosed,
            remoteUncertain: settlement.remoteUncertain,
            abortAcknowledged: settlement.abortAcknowledged,
            complete: settlement.complete,
          });
          this.pending.delete(role);
        });
      },
    });
  }

  /** Wrap the REAL MediaProcess: register each actual file producer before
   * spawn, record only after its close and size inspection. Read-only probes
   * use the same live guard but do not invent writers. Faststart is the same
   * playback producer; primary and fallback JPEG retain separate allocations. */
  async run(
    command: MediaCommand,
    runner: MediaRunner,
    files: Pick<MediaFiles, 'size'>,
    signal: AbortSignal,
  ): Promise<{ stdout: string }> {
    assertMediaCommand(command);
    if (command.cwd !== this.binding.workspace.cwd || !this.claim)
      throw new ProcessingFenceError();
    if (command.kind !== 'encode' && command.kind !== 'thumbnail')
      return await runner.run(command, this, signal);
    const name = command.args.at(-1);
    const role =
      name === 'playback.mp4'
        ? 'local-playback'
        : name === 'thumbnail.jpg'
          ? 'local-thumbnail'
          : name === 'thumbnail-fallback.jpg'
            ? 'local-thumbnail-fallback'
            : undefined;
    if (!role) throw new ProcessingFenceError();
    const cap =
      role === 'local-playback'
        ? this.binding.limits.mp4
        : this.binding.limits.jpeg;
    if (command.fileSizeCeilingBytes !== BigInt(cap))
      throw new ProcessingFenceError();
    await this.serial(async () => {
      this.handle = await this.registry.register(this.handle, {
        role,
        path: join(command.cwd, name!),
        key: null,
        cap,
        expectedBytes: cap,
        identity: null,
      });
      this.pending.add(role);
    });
    let result: { stdout: string } | undefined;
    let error: unknown;
    let closed = false;
    let bytes = 0n;
    try {
      result = await runner.run(command, this, signal);
      closed = true;
    } catch (failure) {
      error = failure;
      closed = failure instanceof MediaProcessError;
    }
    if (closed && !error) {
      try {
        bytes = await files.size(join(command.cwd, name!), {
          guard: this,
          signal,
          deadline: Date.now() + 5000,
        });
      } catch (failure) {
        if (!(role !== 'local-playback' && isMissing(failure))) {
          error = failure;
          closed = false;
        }
      }
    }
    this.uncertain ||= !closed;
    await this.serial(async () => {
      this.handle = await this.registry.record(this.handle, role, {
        bytes: (bytes > BigInt(cap) ? BigInt(cap) : bytes).toString(),
        localClosed: closed,
        transportClosed: true,
        complete: closed && !error && bytes > 0n && bytes < BigInt(cap),
        remoteUncertain: false,
        abortAcknowledged: false,
      });
      this.pending.delete(role);
    });
    if (error)
      throw error instanceof Error
        ? error
        : new Error('Media processing failed', { cause: error });
    if (bytes >= BigInt(cap)) throw new MediaProcessError('OUTPUT_LIMIT');
    return result!;
  }
}
