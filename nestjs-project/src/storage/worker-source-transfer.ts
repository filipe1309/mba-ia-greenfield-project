import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, open, realpath, type FileHandle } from 'node:fs/promises';
import { isAbsolute, join, normalize } from 'node:path';
import { Readable } from 'node:stream';
import { GetObjectCommand, type S3Client } from '@aws-sdk/client-s3';
import { scheduleMediaDeadline } from '../media/media-deadline';
import {
  fileIdentity,
  type MediaFileIdentity,
} from '../media/media-file-evidence';
import type { ExecutionClaim } from '../videos/processing-execution-store.service';
import {
  sameExecution,
  snapshotExecution,
} from '../videos/processing-execution-identity';

export interface SourceTransferRequest {
  /** Optional for legacy transfers; required to use the result in finalization. */
  readonly execution?: ExecutionClaim;
  readonly cwd: string;
  readonly key: string;
  /** Opaque object ETag from trusted completion/HEAD, NOT a multipart MD5. */
  readonly etag: string;
  readonly metadata: Readonly<Record<string, string>>;
  readonly expectedBytes: bigint;
  /** Dedicated input-file allocation, not the whole shared device budget. */
  readonly reservedBytes: bigint;
  readonly signal: AbortSignal;
  readonly deadline: number;
}

export interface SourceWriterSettlement {
  /** Lower bound only on failure: a failed syscall may have written bytes. */
  readonly writtenBytes: bigint;
  readonly localClosed: boolean;
  readonly sourceClosed: boolean;
  /** Complete bytes/identity, NOT media validity, ready, cleanup or release. */
  readonly complete: boolean;
}

export interface SourceWriterRegistration {
  /** Revalidate durable reservation + generation/fence, without renewing stale ownership. */
  check(signal: AbortSignal): Promise<void>;
  /** Persist observations only. Never release reservation/delete a partial here.
   * Failure/uncertainty retains the FULL allocation, not writtenBytes. */
  record(settlement: SourceWriterSettlement): Promise<void>;
}

/** Trusted worker-only capability. register MUST durably bind the unique local
 * path, source identity, dedicated finite allocation and current execution fence
 * BEFORE returning. No production issuer is supplied in this increment.
 * An upload reservation, projection number or HTTP input is NOT this permit. */
export interface SourceTransferPermit {
  register(
    request: Readonly<SourceTransferRequest>,
  ): Promise<SourceWriterRegistration>;
}

export class SourceTransferError extends Error {
  constructor() {
    super('Source transfer failed');
  }
}

export interface SourceTransferReceipt {
  readonly path: string;
  readonly bytes: bigint;
  readonly md5: string;
  readonly sha256: string;
  /** fstat of the owned writer after its last write, before settled close. */
  readonly identity: MediaFileIdentity;
}

const sourceReceipts = new WeakMap<
  object,
  {
    permit: SourceTransferPermit;
    registration: SourceWriterRegistration;
    request: Readonly<SourceTransferRequest>;
  }
>();

export async function assertCurrentSourceTransferReceipt(
  input: unknown,
  permit: SourceTransferPermit,
  claim: ExecutionClaim,
): Promise<{ receipt: SourceTransferReceipt; cwd: string; sessionId: string }> {
  try {
    if (!input || typeof input !== 'object') throw new SourceTransferError();
    const issued = sourceReceipts.get(input);
    if (
      !issued ||
      issued.permit !== permit ||
      !issued.request.execution ||
      !sameExecution(issued.request.execution, claim)
    )
      throw new SourceTransferError();
    const active = () => {
      if (
        issued.request.signal.aborted ||
        Date.now() >= issued.request.deadline
      )
        throw new SourceTransferError();
    };
    active();
    await issued.registration.check(issued.request.signal);
    active();
    return Object.freeze({
      receipt: input as SourceTransferReceipt,
      cwd: issued.request.cwd,
      sessionId: issued.request.metadata['session-id'],
    });
  } catch {
    throw new SourceTransferError();
  }
}

/** Worker-only primitive, deliberately NOT registered in StorageModule/API or
 * MediaProcessor. Private canonical 0700 workspace and immutable original must
 * be owned by the caller; no concurrent same-UID mutation of its ancestry.
 * No mkdir, delete, retry, release, upload, media normalization or ready commit.
 * Backpressure: one SDK chunk and one awaited file write at a time; no complete
 * video buffer. Byte cap is enforced BEFORE EACH syscall, not by statfs polling.
 * I/O/close/registration that never settles intentionally retains this call and
 * its durable ownership; external worker watchdog remains mandatory. */
export class WorkerSourceTransfer {
  constructor(
    private readonly client: S3Client,
    private readonly bucket: string,
  ) {}

  async download(
    input: SourceTransferRequest,
    permit: SourceTransferPermit,
  ): Promise<SourceTransferReceipt> {
    const request = this.snapshot(input);
    let registration: SourceWriterRegistration;
    try {
      registration = await permit.register(request);
    } catch {
      // Registration may have committed despite a lost ACK. No I/O follows;
      // its durable owner must reconcile, never infer release from this error.
      throw new SourceTransferError();
    }

    const controller = new AbortController();
    let handle: FileHandle | undefined;
    let source: Readable | undefined;
    let sourceClosure: Promise<void> | undefined;
    let sourceClosed = true;
    let localClosed = true;
    let failed = false;
    let complete = false;
    let writtenBytes = 0n;
    let identity: MediaFileIdentity | undefined;
    let poll: ReturnType<typeof setTimeout> | undefined;
    let monitoring: Promise<void> | undefined;
    let stopping = false;
    const hash = createHash('md5');
    const sha256 = createHash('sha256');
    const fail = () => {
      failed = true;
      controller.abort();
      source?.destroy();
    };
    const check = async (): Promise<void> => {
      if (
        controller.signal.aborted ||
        request.signal.aborted ||
        Date.now() >= request.deadline
      ) {
        throw new SourceTransferError();
      }
      await registration.check(controller.signal);
      if (
        controller.signal.aborted ||
        request.signal.aborted ||
        Date.now() >= request.deadline
      ) {
        throw new SourceTransferError();
      }
    };
    const monitor = async (): Promise<void> => {
      try {
        await check();
      } catch {
        fail();
      }
      if (!stopping && !failed) {
        poll = setTimeout(() => {
          monitoring = monitor();
        }, 1_000);
      }
    };
    request.signal.addEventListener('abort', fail, { once: true });
    const cancelDeadline = scheduleMediaDeadline(request.deadline, fail);
    const path = join(request.cwd, 'input.media');
    try {
      await check();
      const directory = await lstat(request.cwd);
      await check();
      const resolved = await realpath(request.cwd);
      await check();
      if (
        !directory.isDirectory() ||
        directory.isSymbolicLink() ||
        directory.uid !== process.getuid?.() ||
        (directory.mode & 0o077) !== 0 ||
        resolved !== request.cwd
      )
        throw new SourceTransferError();
      handle = await open(
        path,
        constants.O_CREAT |
          constants.O_EXCL |
          constants.O_WRONLY |
          constants.O_NOFOLLOW,
        0o600,
      );
      localClosed = false;
      await check();
      const info = await handle.stat();
      await check();
      if (
        !info.isFile() ||
        info.nlink !== 1 ||
        info.size !== 0 ||
        info.uid !== process.getuid?.() ||
        (info.mode & 0o077) !== 0
      )
        throw new SourceTransferError();

      // Start monitoring before acquiring a response. Abort cannot prove SDK
      // settlement; a late response is still owned, destroyed and joined below.
      poll = setTimeout(() => {
        monitoring = monitor();
      }, 1_000);
      sourceClosed = false;
      const response = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: request.key,
          IfMatch: request.etag,
        }),
        { abortSignal: controller.signal },
      );
      if (!(response.Body instanceof Readable)) throw new SourceTransferError();
      source = response.Body;
      source.on('error', fail);
      sourceClosure = source.closed
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            source!.once('close', resolve);
          });
      await check();
      if (
        response.$metadata.httpStatusCode !== 200 ||
        !Number.isSafeInteger(response.ContentLength) ||
        BigInt(response.ContentLength!) !== request.expectedBytes ||
        response.ETag !== request.etag ||
        response.ContentRange !== undefined ||
        Object.entries(request.metadata).some(
          ([key, value]) => response.Metadata?.[key] !== value,
        )
      ) {
        throw new SourceTransferError();
      }

      for await (const chunk of source) {
        await check();
        // Node SDK response must remain a byte stream, never setEncoding/text
        // or objectMode. Refuse an over-limit chunk rather than write a prefix.
        if (
          !Buffer.isBuffer(chunk) ||
          BigInt(chunk.length) > request.expectedBytes - writtenBytes ||
          BigInt(chunk.length) > request.reservedBytes - writtenBytes
        )
          throw new SourceTransferError();
        let offset = 0;
        while (offset < chunk.length) {
          await check();
          const length = chunk.length - offset;
          if (
            BigInt(length) > request.reservedBytes - writtenBytes ||
            BigInt(length) > request.expectedBytes - writtenBytes
          )
            throw new SourceTransferError();
          const result = await handle.write(
            chunk,
            offset,
            length,
            Number(writtenBytes),
          );
          if (
            !Number.isSafeInteger(result.bytesWritten) ||
            result.bytesWritten <= 0 ||
            result.bytesWritten > length
          )
            throw new SourceTransferError();
          hash.update(chunk.subarray(offset, offset + result.bytesWritten));
          sha256.update(chunk.subarray(offset, offset + result.bytesWritten));
          offset += result.bytesWritten;
          writtenBytes += BigInt(result.bytesWritten);
          await check();
        }
      }
      await check();
      if (writtenBytes !== request.expectedBytes)
        throw new SourceTransferError();
      complete = true;
    } catch {
      fail();
    } finally {
      stopping = true;
      if (poll !== undefined) clearTimeout(poll);
      // Request local destruction even after end; end/SDK rejection/abort are
      // NOT close. Missing close keeps ownership pending without a timer race.
      source?.destroy();
      if (handle) {
        try {
          if (complete && !failed) {
            await check();
            identity = fileIdentity(await handle.stat({ bigint: true }));
            await check();
            if (identity.size !== writtenBytes) failed = true;
          }
        } catch {
          failed = true;
        }
        try {
          await handle.close();
          localClosed = true;
        } catch {
          failed = true;
        }
      }
      if (sourceClosure) {
        await sourceClosure;
        sourceClosed = true;
      }
      if (monitoring) await monitoring;
      if (poll !== undefined) clearTimeout(poll);
      cancelDeadline();
      request.signal.removeEventListener('abort', fail);
      source?.removeListener('error', fail);
    }
    try {
      await check();
    } catch {
      failed = true;
    }
    try {
      await registration.record(
        Object.freeze({
          writtenBytes,
          localClosed,
          sourceClosed,
          complete: complete && !failed && localClosed && sourceClosed,
        }),
      );
    } catch {
      throw new SourceTransferError();
    }
    // Recording observations may await a durable ACK across a fence change.
    // It never grants ownership to return the downloaded artifact.
    try {
      await check();
    } catch {
      throw new SourceTransferError();
    }
    if (
      failed ||
      !complete ||
      !identity ||
      !localClosed ||
      !sourceClosed ||
      request.signal.aborted ||
      Date.now() >= request.deadline
    )
      throw new SourceTransferError();
    // Both incremental digests cover precisely the successful short writes;
    // opaque ETag is never interpreted as a digest. Not media/ready evidence.
    const receipt = Object.freeze({
      path,
      bytes: writtenBytes,
      identity,
      md5: hash.digest('base64'),
      sha256: sha256.digest('hex'),
    });
    sourceReceipts.set(receipt, { permit, registration, request });
    return receipt;
  }

  private snapshot(
    input: SourceTransferRequest,
  ): Readonly<SourceTransferRequest> {
    if (
      !input ||
      !this.bucket ||
      !isAbsolute(input.cwd) ||
      input.cwd === '/' ||
      normalize(input.cwd) !== input.cwd ||
      !/^\/[A-Za-z0-9_./-]+$/.test(input.cwd) ||
      input.cwd.split('/').includes('..') ||
      !input.key ||
      input.key.startsWith('/') ||
      input.key.includes('://') ||
      input.key
        .split('/')
        .some((part) => !part || part === '..' || part === '.') ||
      Buffer.byteLength(input.key) > 1024 ||
      [...input.key].some((character) => {
        const code = character.charCodeAt(0);
        return code < 32 || code === 127 || code === 92;
      }) ||
      !input.etag ||
      Buffer.byteLength(input.etag) > 256 ||
      [...input.etag].some((character) =>
        [0, 10, 13].includes(character.charCodeAt(0)),
      ) ||
      typeof input.expectedBytes !== 'bigint' ||
      typeof input.reservedBytes !== 'bigint' ||
      input.expectedBytes <= 0n ||
      input.reservedBytes < input.expectedBytes ||
      input.reservedBytes > BigInt(Number.MAX_SAFE_INTEGER) ||
      !Number.isSafeInteger(input.deadline) ||
      input.deadline <= Date.now() ||
      !input.signal ||
      input.signal.aborted ||
      !input.metadata ||
      ['video-id', 'session-id', 'generation', 'declared-size'].some(
        (key) =>
          typeof input.metadata[key] !== 'string' || !input.metadata[key],
      ) ||
      input.metadata['declared-size'] !== input.expectedBytes.toString()
    )
      throw new SourceTransferError();
    const execution = input.execution
      ? snapshotExecution(input.execution)
      : undefined;
    if (
      execution &&
      (execution.payload.originalKey !== input.key ||
        execution.payload.videoId !== input.metadata['video-id'] ||
        String(execution.payload.generation) !== input.metadata.generation)
    )
      throw new SourceTransferError();
    return Object.freeze({
      ...input,
      execution,
      metadata: Object.freeze({ ...input.metadata }),
    });
  }
}
