import { createHash, randomUUID } from 'node:crypto';
import { constants, type BigIntStats } from 'node:fs';
import { lstat, open, realpath, type FileHandle } from 'node:fs/promises';
import { isAbsolute, join, normalize } from 'node:path';
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  HeadObjectCommand,
  UploadPartCommand,
  type ServiceOutputTypes,
} from '@aws-sdk/client-s3';
import { PHASE03_DEFAULTS } from '../config/phase03.constants';
import { scheduleMediaDeadline } from '../media/media-deadline';
import {
  sameFileIdentity,
  type MediaFileEvidence,
} from '../media/media-file-evidence';
import type { ExecutionClaim } from '../videos/processing-execution-store.service';
import {
  sameExecution,
  snapshotExecution,
} from '../videos/processing-execution-identity';

const artifacts = {
  playback: { name: 'playback.mp4', contentType: 'video/mp4' },
  thumbnail: { name: 'thumbnail.jpg', contentType: 'image/jpeg' },
  'thumbnail-fallback': {
    name: 'thumbnail-fallback.jpg',
    contentType: 'image/jpeg',
  },
} as const;
const receiptBrand: unique symbol = Symbol('HEAD_VERIFIED_WORKER_ARTIFACT');
const readSize = 1_048_576;
// Non-exported issuance registry: copying the symbol/fields is not authority.
// Process-local ONLY; a restart requires trusted HEAD + durable-binding
// revalidation by a future orchestrator, never deserializing this capability.
const issuedReceipts = new WeakMap<
  object,
  {
    readonly permit: ArtifactUploadPermit;
    readonly registration: ArtifactWriterRegistration;
    readonly binding: Readonly<ArtifactWriterBinding>;
  }
>();

export interface ArtifactFileIdentity {
  readonly dev: bigint;
  readonly ino: bigint;
  readonly mtimeNs: bigint;
  readonly ctimeNs: bigint;
}

/** Trusted worker input ONLY. Identity must come from the finalized, validated
 * local artifact after its producer closes. No arbitrary path/key is accepted.
 * Caller exclusively owns canonical private workspace/ancestry and prevents
 * concurrent same-UID mutation. This is not a same-UID attacker sandbox. */
export interface ArtifactUploadRequest {
  /** Required only for finalization; attemptId remains a local grouping label,
   * not a second durable execution token. */
  readonly execution?: ExecutionClaim;
  readonly cwd: string;
  readonly artifact: keyof typeof artifacts;
  readonly videoId: string;
  readonly sessionId: string;
  readonly attemptId: string;
  readonly generation: number;
  readonly fence: string;
  readonly expectedBytes: bigint;
  /** Dedicated remote allocation, supplied externally, NOT production admission
   * or a qualified CRF/physical output bound. Never borrow the upload claim. */
  readonly reservedBytes: bigint;
  readonly identity: ArtifactFileIdentity;
  readonly signal: AbortSignal;
  readonly deadline: number;
}

export interface ArtifactWriterBinding extends ArtifactUploadRequest {
  readonly bucket: string;
  readonly path: string;
  readonly key: string;
  readonly metadata: Readonly<Record<string, string>>;
}

export type ArtifactStorageCommand =
  | CreateMultipartUploadCommand
  | UploadPartCommand
  | CompleteMultipartUploadCommand
  | HeadObjectCommand
  | AbortMultipartUploadCommand;

/** Ordinary S3Client remains structurally compatible. Production worker use
 * requires WorkerStorageTransport AND its observe bound to the registration;
 * injecting a plain client never grants transport-close authority. */
export interface ArtifactStorageSender {
  send(
    command: ArtifactStorageCommand,
    options: { abortSignal: AbortSignal },
  ): Promise<ServiceOutputTypes>;
}

export interface ArtifactWriterSettlement {
  readonly uploadId: string | undefined;
  /** Bytes handed to SDK, including a failed/ambiguous part. Not materialized
   * physical bytes and never grounds to shrink/release the FULL allocation. */
  readonly sentBytes: bigint;
  readonly localClosed: boolean;
  readonly requestsClosed: boolean;
  readonly remoteUncertain: boolean;
  readonly abortAcknowledged: boolean;
  readonly complete: boolean;
}

export interface ArtifactWriterRegistration {
  /** Revalidate durable allocation + execution generation/fence, not renew stale ownership. */
  check(signal: AbortSignal): Promise<void>;
  /** Persist upload ID before allowing any UploadPart. Lost ACK retains claim. */
  bindUpload(uploadId: string): Promise<void>;
  /** Arm observation for THIS command BEFORE send; resolve only after every
   * actual transport request closes (including late acquisition/retries).
   * Rejection means unknown close, NOT closed. send settlement/abort/deadline/
   * NoSuchUpload are NOT implementations of this contract. The injected client
   * must have a trusted instrumented request handler and maxAttempts=1, as in
   * StorageModule. WorkerStorageTransport supplies the observer/sender pair;
   * durable permit adaptation and worker lifecycle composition remain external. */
  observe(command: ArtifactStorageCommand): Promise<void>;
  /** Observations only. No deletion, release, or ready promotion, even on abort ACK. */
  record(settlement: Readonly<ArtifactWriterSettlement>): Promise<void>;
}

export interface ArtifactUploadPermit {
  /** MUST durably bind unique key/local identity/dedicated finite cap and live
   * execution fence BEFORE returning and before ANY local/remote I/O. A new
   * invocation gets a fresh nonce and must acquire its OWN allocation, never
   * reassign a prior unresolved writer. Projection/HTTP input is not a permit. */
  register(
    binding: Readonly<ArtifactWriterBinding>,
  ): Promise<ArtifactWriterRegistration>;
}

export interface ArtifactUploadReceipt {
  readonly [receiptBrand]: true;
  readonly key: string;
  readonly bucket: string;
  readonly videoId: string;
  readonly sessionId: string;
  readonly generation: number;
  readonly fence: string;
  readonly attemptId: string;
  readonly artifact: ArtifactUploadRequest['artifact'];
  readonly contentType: 'video/mp4' | 'image/jpeg';
  readonly metadata: Readonly<Record<string, string>>;
  readonly bytes: bigint;
  readonly etag: string;
  /** Incremental digest of local uploaded bytes, NOT derived from multipart ETag
   * and NOT asserted to be a remotely returned full-object checksum. */
  readonly sha256: string;
}

export class ArtifactUploadError extends Error {
  constructor() {
    super('Artifact upload failed');
  }
}

export type ArtifactReceiptExpectation = Pick<
  ArtifactWriterBinding,
  | 'key'
  | 'bucket'
  | 'videoId'
  | 'sessionId'
  | 'generation'
  | 'fence'
  | 'attemptId'
  | 'artifact'
  | 'expectedBytes'
>;

/** Assert actual primitive issuance, exact attempt/object identity and the SAME
 * permit, then recheck its live registration (before and after await). This is
 * upload proof, NOT decode/metadata qualification or a durable DB receipt.
 * Registration is a trusted dependency; no production issuer/observer is
 * supplied here. A ready transaction must additionally validate the canonical
 * payload/fence/attempt and lease under the database lock.
 * Never replace that atomic predicate with this pre-transaction check. */
export async function assertCurrentArtifactUploadReceipt(
  input: unknown,
  permit: ArtifactUploadPermit,
  expected: ArtifactReceiptExpectation,
): Promise<ArtifactUploadReceipt> {
  try {
    if (!input || typeof input !== 'object') throw new ArtifactUploadError();
    const issued = issuedReceipts.get(input);
    if (!issued || issued.permit !== permit || !expected)
      throw new ArtifactUploadError();
    const { binding, registration } = issued;
    for (const key of [
      'key',
      'bucket',
      'videoId',
      'sessionId',
      'generation',
      'fence',
      'attemptId',
      'artifact',
      'expectedBytes',
    ] as const) {
      if (expected[key] !== binding[key]) throw new ArtifactUploadError();
    }
    const active = (): void => {
      if (binding.signal.aborted || Date.now() >= binding.deadline)
        throw new ArtifactUploadError();
    };
    active();
    await registration.check(binding.signal);
    active();
    // Only the immutable object inserted at successful issuance reaches here.
    return input as ArtifactUploadReceipt;
  } catch {
    throw new ArtifactUploadError();
  }
}

export async function assertFinalizationArtifactReceipt(
  input: unknown,
  permit: ArtifactUploadPermit,
  expected: {
    claim: ExecutionClaim;
    path: string;
    bytes: bigint;
    sessionId: string;
    role: 'playback' | 'thumbnail';
    evidence: MediaFileEvidence;
  },
): Promise<ArtifactUploadReceipt> {
  if (!input || typeof input !== 'object') throw new ArtifactUploadError();
  const issued = issuedReceipts.get(input);
  if (!issued || issued.permit !== permit) throw new ArtifactUploadError();
  const binding = issued.binding;
  if (
    !binding.execution ||
    !sameExecution(binding.execution, expected.claim) ||
    binding.path !== expected.path ||
    binding.expectedBytes !== expected.bytes ||
    binding.sessionId !== expected.sessionId ||
    !sameFileIdentity(
      { ...binding.identity, size: binding.expectedBytes },
      expected.evidence.identity,
    ) ||
    !/^[a-f0-9]{64}$/.test(expected.evidence.sha256) ||
    (input as ArtifactUploadReceipt).sha256 !==
      Buffer.from(expected.evidence.sha256, 'hex').toString('base64') ||
    (expected.role === 'playback'
      ? binding.artifact !== 'playback'
      : !['thumbnail', 'thumbnail-fallback'].includes(binding.artifact))
  ) {
    throw new ArtifactUploadError();
  }
  return await assertCurrentArtifactUploadReceipt(input, permit, binding);
}

/** Worker-only, deliberately no Nest provider/MediaProcessor wiring.
 * Reuses the injected internal SDK client, NOT a new client or lib-storage
 * uploader. StorageService's control-plane methods hide deadlines/close and
 * enforce original-upload size rules, so cannot safely implement this port.
 * One reusable <=64MiB buffer, <=1MiB reads, one request at a time; no whole-file
 * read/concat, no concurrent parts, retries, delete, release or ready commit.
 * Unsettled I/O/close/check retains this promise and durable ownership. External
 * watchdog + reliable transport observation remain composition requirements. */
export class WorkerArtifactUpload {
  constructor(
    private readonly client: ArtifactStorageSender,
    private readonly bucket: string,
  ) {}

  async upload(
    input: ArtifactUploadRequest,
    permit: ArtifactUploadPermit,
  ): Promise<ArtifactUploadReceipt> {
    let binding: Readonly<ArtifactWriterBinding>;
    try {
      binding = this.snapshot(input);
    } catch {
      throw new ArtifactUploadError();
    }
    let registration: ArtifactWriterRegistration;
    try {
      registration = await permit.register(binding);
    } catch {
      throw new ArtifactUploadError();
    }

    const controller = new AbortController();
    let handle: FileHandle | undefined;
    let localClosed = true;
    let requestsClosed = true;
    let remoteUncertain = false;
    let ambiguous = false;
    let unsafeCleanup = false;
    let failed = false;
    let complete = false;
    let completionAttempted = false;
    let abortAcknowledged = false;
    let uploadId: string | undefined;
    let sentBytes = 0n;
    let readBytes = 0n;
    let etag = '';
    let poll: ReturnType<typeof setTimeout> | undefined;
    let monitoring: Promise<void> | undefined;
    let stopping = false;
    const hash = createHash('sha256');
    const fail = () => {
      failed = true;
      unsafeCleanup = true;
      controller.abort();
    };
    const check = async (): Promise<void> => {
      try {
        if (
          controller.signal.aborted ||
          binding.signal.aborted ||
          Date.now() >= binding.deadline
        )
          throw new ArtifactUploadError();
        await registration.check(controller.signal);
        if (
          controller.signal.aborted ||
          binding.signal.aborted ||
          Date.now() >= binding.deadline
        )
          throw new ArtifactUploadError();
      } catch {
        fail();
        throw new ArtifactUploadError();
      }
    };
    const monitor = async (): Promise<void> => {
      try {
        await check();
      } catch {
        fail();
      }
      // Local failure still owns a possible cleanup request. Keep checking its
      // fence until cleanup joins; only unsafe ownership/cancellation stops polls.
      if (!stopping && !unsafeCleanup)
        poll = setTimeout(() => {
          monitoring = monitor();
        }, PHASE03_DEFAULTS.reservationPollMs);
    };
    // Both promises are owned from acquisition, with rejection handlers attached
    // before waiting. No Promise.race and no inference from SDK settlement.
    const send = async (command: ArtifactStorageCommand) => {
      await check();
      const closure = (async (): Promise<void> => {
        try {
          await registration.observe(command);
        } catch {
          // React independently of SDK settlement, including a stalled send.
          // Aborting requests cancellation; it does NOT establish their close.
          requestsClosed = false;
          ambiguous = true;
          remoteUncertain = true;
          fail();
          throw new ArtifactUploadError();
        }
      })();
      const closed = Promise.allSettled([closure]);
      let result: ServiceOutputTypes | undefined;
      let sendFailed = false;
      try {
        result = await this.client.send(command, {
          abortSignal: controller.signal,
        });
      } catch {
        sendFailed = true;
        ambiguous = true;
        remoteUncertain = true;
        controller.abort();
      }
      const [observation] = await closed;
      if (observation.status !== 'fulfilled') {
        requestsClosed = false;
        ambiguous = true;
        remoteUncertain = true;
        throw new ArtifactUploadError();
      }
      if (sendFailed || !result) throw new ArtifactUploadError();
      await check();
      return result;
    };
    const assertSource = async (): Promise<void> => {
      await check();
      const info = await handle!.stat({ bigint: true });
      await check();
      this.assertIdentity(info, binding);
    };
    binding.signal.addEventListener('abort', fail, { once: true });
    const cancelDeadline = scheduleMediaDeadline(binding.deadline, fail);
    try {
      await check();
      const directory = await lstat(binding.cwd);
      await check();
      const resolved = await realpath(binding.cwd);
      await check();
      if (
        !directory.isDirectory() ||
        directory.isSymbolicLink() ||
        directory.uid !== process.getuid?.() ||
        (directory.mode & 0o077) !== 0 ||
        resolved !== binding.cwd
      )
        throw new ArtifactUploadError();
      handle = await open(
        binding.path,
        constants.O_RDONLY | constants.O_NOFOLLOW,
      );
      localClosed = false;
      await assertSource();
      poll = setTimeout(() => {
        monitoring = monitor();
      }, PHASE03_DEFAULTS.reservationPollMs);
      remoteUncertain = true;
      const created = await send(
        new CreateMultipartUploadCommand({
          Bucket: binding.bucket,
          Key: binding.key,
          Metadata: { ...binding.metadata },
          ContentType: artifacts[binding.artifact].contentType,
        }),
      );
      if (
        !('UploadId' in created) ||
        typeof created.UploadId !== 'string' ||
        !created.UploadId ||
        !('Key' in created) ||
        created.Key !== binding.key ||
        !('Bucket' in created) ||
        created.Bucket !== binding.bucket
      ) {
        ambiguous = true;
        throw new ArtifactUploadError();
      }
      uploadId = created.UploadId;
      await check();
      await registration.bindUpload(uploadId);
      await check();
      const partSize = PHASE03_DEFAULTS.partSizeBytes;
      const count = Number(
        (binding.expectedBytes + BigInt(partSize) - 1n) / BigInt(partSize),
      );
      const buffer = Buffer.alloc(
        Number(
          binding.expectedBytes < BigInt(partSize)
            ? binding.expectedBytes
            : BigInt(partSize),
        ),
      );
      const parts: { PartNumber: number; ETag: string }[] = [];
      for (let partNumber = 1; partNumber <= count; partNumber++) {
        const remaining = binding.expectedBytes - readBytes;
        const length = Number(
          remaining < BigInt(partSize) ? remaining : BigInt(partSize),
        );
        if (
          length <= 0 ||
          length > partSize ||
          (partNumber < count && length !== partSize)
        )
          throw new ArtifactUploadError();
        let filled = 0;
        while (filled < length) {
          await check();
          const wanted = Math.min(readSize, length - filled);
          if (
            BigInt(wanted) > binding.expectedBytes - readBytes ||
            BigInt(wanted) > binding.reservedBytes - readBytes
          )
            throw new ArtifactUploadError();
          const { bytesRead } = await handle.read(
            buffer,
            filled,
            wanted,
            Number(readBytes),
          );
          await check();
          if (
            !Number.isSafeInteger(bytesRead) ||
            bytesRead <= 0 ||
            bytesRead > wanted
          )
            throw new ArtifactUploadError();
          hash.update(buffer.subarray(filled, filled + bytesRead));
          filled += bytesRead;
          readBytes += BigInt(bytesRead);
        }
        await assertSource();
        await check();
        if (
          filled !== length ||
          BigInt(length) > binding.expectedBytes - sentBytes ||
          BigInt(length) > binding.reservedBytes - sentBytes
        )
          throw new ArtifactUploadError();
        const body = buffer.subarray(0, length);
        const md5 = createHash('md5').update(body).digest('base64');
        sentBytes += BigInt(length);
        const uploaded = await send(
          new UploadPartCommand({
            Bucket: binding.bucket,
            Key: binding.key,
            UploadId: uploadId,
            PartNumber: partNumber,
            Body: body,
            ContentLength: length,
            ContentMD5: md5,
          }),
        );
        if (!('ETag' in uploaded) || !validEtag(uploaded.ETag)) {
          ambiguous = true;
          throw new ArtifactUploadError();
        }
        parts.push({ PartNumber: partNumber, ETag: uploaded.ETag });
      }
      await assertSource();
      if (
        readBytes !== binding.expectedBytes ||
        sentBytes !== binding.expectedBytes ||
        parts.length !== count
      )
        throw new ArtifactUploadError();
      await check();
      completionAttempted = true;
      const completed = await send(
        new CompleteMultipartUploadCommand({
          Bucket: binding.bucket,
          Key: binding.key,
          UploadId: uploadId,
          IfNoneMatch: '*',
          MultipartUpload: { Parts: parts },
        }),
      );
      if (
        !('ETag' in completed) ||
        !validEtag(completed.ETag) ||
        !('Key' in completed) ||
        completed.Key !== binding.key ||
        !('Bucket' in completed) ||
        completed.Bucket !== binding.bucket
      )
        throw new ArtifactUploadError();
      etag = completed.ETag;
      const head = await send(
        new HeadObjectCommand({
          Bucket: binding.bucket,
          Key: binding.key,
          IfMatch: etag,
        }),
      );
      if (
        head.$metadata.httpStatusCode !== 200 ||
        !('ContentLength' in head) ||
        !Number.isSafeInteger(head.ContentLength) ||
        BigInt(head.ContentLength!) !== binding.expectedBytes ||
        !('ETag' in head) ||
        head.ETag !== etag ||
        !('ContentType' in head) ||
        head.ContentType !== artifacts[binding.artifact].contentType ||
        !('Metadata' in head) ||
        Object.entries(binding.metadata).some(
          ([key, value]) => head.Metadata?.[key] !== value,
        )
      )
        throw new ArtifactUploadError();
      await assertSource();
      remoteUncertain = false;
      complete = true;
    } catch {
      failed = true;
    } finally {
      if (handle) {
        try {
          await handle.close();
          localClosed = true;
        } catch {
          failed = true;
        }
      }
      // Local-only failure: abort ONLY after actual request/local closures and a
      // fresh live fence. Never abort a completion candidate or an uncertain
      // send. Cleanup observes the same guard, cancellation and close contract.
      if (
        failed &&
        uploadId &&
        !completionAttempted &&
        !ambiguous &&
        !unsafeCleanup &&
        localClosed &&
        requestsClosed
      ) {
        try {
          await check();
          const response = await send(
            new AbortMultipartUploadCommand({
              Bucket: binding.bucket,
              Key: binding.key,
              UploadId: uploadId,
            }),
          );
          abortAcknowledged = response.$metadata.httpStatusCode === 204;
        } catch {
          /* Retain FULL allocation, including NoSuchUpload/timeout. */
        }
      }
      // Cleanup send AND its independent close observation are now joined.
      // Keep periodic fence cancellation and the original deadline until here.
      stopping = true;
      if (poll !== undefined) clearTimeout(poll);
      if (monitoring) await monitoring;
      if (poll !== undefined) clearTimeout(poll);
      cancelDeadline();
      binding.signal.removeEventListener('abort', fail);
    }
    try {
      await check();
    } catch {
      failed = true;
    }
    const success = complete && !failed && localClosed && requestsClosed;
    try {
      await registration.record(
        Object.freeze({
          uploadId,
          sentBytes,
          localClosed,
          requestsClosed,
          remoteUncertain: remoteUncertain || !success,
          abortAcknowledged,
          complete: success,
        }),
      );
    } catch {
      throw new ArtifactUploadError();
    }
    // A settlement ACK is not permission to return under a now-stale fence.
    await check();
    if (!success || binding.signal.aborted || Date.now() >= binding.deadline)
      throw new ArtifactUploadError();
    const receipt: ArtifactUploadReceipt = Object.freeze({
      [receiptBrand]: true as const,
      key: binding.key,
      bucket: binding.bucket,
      videoId: binding.videoId,
      sessionId: binding.sessionId,
      generation: binding.generation,
      fence: binding.fence,
      attemptId: binding.attemptId,
      artifact: binding.artifact,
      contentType: artifacts[binding.artifact].contentType,
      metadata: binding.metadata,
      bytes: sentBytes,
      etag,
      sha256: hash.digest('base64'),
    });
    issuedReceipts.set(receipt, { permit, registration, binding });
    return receipt;
  }

  private assertIdentity(
    info: BigIntStats,
    binding: ArtifactWriterBinding,
  ): void {
    if (
      !info.isFile() ||
      info.nlink !== 1n ||
      info.uid !== BigInt(process.getuid!()) ||
      (info.mode & 0o077n) !== 0n ||
      info.size !== binding.expectedBytes ||
      (['dev', 'ino', 'mtimeNs', 'ctimeNs'] as const).some(
        (key) => info[key] !== binding.identity[key],
      )
    )
      throw new ArtifactUploadError();
  }

  private snapshot(
    input: ArtifactUploadRequest,
  ): Readonly<ArtifactWriterBinding> {
    const uuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    if (
      !input ||
      !this.bucket ||
      !isAbsolute(input.cwd) ||
      input.cwd === '/' ||
      normalize(input.cwd) !== input.cwd ||
      !/^\/[A-Za-z0-9_./-]+$/.test(input.cwd) ||
      input.cwd.split('/').includes('..') ||
      !Object.hasOwn(artifacts, input.artifact) ||
      ![input.videoId, input.sessionId, input.attemptId].every(
        (id) => typeof id === 'string' && uuid.test(id),
      ) ||
      !Number.isSafeInteger(input.generation) ||
      input.generation < 1 ||
      typeof input.fence !== 'string' ||
      !/^[1-9][0-9]{0,18}$/.test(input.fence) ||
      BigInt(input.fence) > 9_223_372_036_854_775_807n ||
      typeof input.expectedBytes !== 'bigint' ||
      typeof input.reservedBytes !== 'bigint' ||
      input.expectedBytes <= 0n ||
      input.reservedBytes < input.expectedBytes ||
      input.reservedBytes > BigInt(Number.MAX_SAFE_INTEGER) ||
      input.expectedBytes > BigInt(PHASE03_DEFAULTS.partSizeBytes) * 10_000n ||
      !input.identity ||
      (['dev', 'ino', 'mtimeNs', 'ctimeNs'] as const).some(
        (key) =>
          typeof input.identity[key] !== 'bigint' || input.identity[key] < 0n,
      ) ||
      !Number.isSafeInteger(input.deadline) ||
      input.deadline <= Date.now() ||
      !input.signal ||
      input.signal.aborted ||
      typeof process.getuid !== 'function'
    )
      throw new ArtifactUploadError();
    const name = artifacts[input.artifact].name;
    const execution = input.execution
      ? snapshotExecution(input.execution)
      : undefined;
    if (
      execution &&
      (execution.payload.videoId !== input.videoId ||
        execution.payload.generation !== input.generation ||
        execution.fence !== input.fence)
    )
      throw new ArtifactUploadError();
    // Fresh nonce prevents a retry ever overwriting an earlier winner/candidate,
    // even within the same attempt. IfNoneMatch also refuses existing objects.
    const key = `processed/${input.videoId}/g${input.generation}/f${input.fence}/${input.attemptId}/${randomUUID()}/${name}`;
    return Object.freeze({
      execution,
      cwd: input.cwd,
      artifact: input.artifact,
      videoId: input.videoId,
      sessionId: input.sessionId,
      attemptId: input.attemptId,
      generation: input.generation,
      fence: input.fence,
      expectedBytes: input.expectedBytes,
      reservedBytes: input.reservedBytes,
      identity: Object.freeze({ ...input.identity }),
      signal: input.signal,
      deadline: input.deadline,
      bucket: this.bucket,
      path: join(input.cwd, name),
      key,
      metadata: Object.freeze({
        'video-id': input.videoId,
        'session-id': input.sessionId,
        generation: String(input.generation),
        'execution-fence': input.fence,
        'attempt-id': input.attemptId,
        'artifact-kind': input.artifact,
        'artifact-bytes': input.expectedBytes.toString(),
        'artifact-key': key,
      }),
    });
  }
}

function validEtag(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= 256 &&
    ![...value].some((character) => {
      const code = character.charCodeAt(0);
      return code < 32 || code === 127;
    })
  );
}
