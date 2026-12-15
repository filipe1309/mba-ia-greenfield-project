import { join } from 'node:path';
import type { VideoMetadata } from '../videos/video-metadata';
import {
  assertMediaOutputCeiling,
  buildDecodeCommand,
  buildEncodeCommand,
  buildProbeCommand,
  buildThumbnailCommand,
  deriveCommand,
  type MediaCommand,
} from './media-commands';
import {
  checkGuard,
  MediaProcessError,
  type MediaIoGuard,
} from './media-process';
import { isMissing } from './media-files';
import { parseMediaProbe, type MediaProbeResult } from './media-probe';
import { mediaDeadline } from './media-deadline';
import {
  checkInspection,
  type MediaInspectionContext,
} from './media-inspection';
import {
  assertSameFileEvidence,
  type MediaFileEvidence,
} from './media-file-evidence';
import {
  assertCurrentSourceTransferReceipt,
  type SourceTransferPermit,
  type SourceTransferReceipt,
} from '../storage/worker-source-transfer';
import type { ExecutionClaim } from '../videos/processing-execution-store.service';
import { snapshotExecution } from '../videos/processing-execution-identity';

export interface MediaRunner {
  run(
    command: MediaCommand,
    guard: MediaIoGuard,
    signal: AbortSignal,
  ): Promise<{ stdout: string }>;
}
export interface MediaFiles {
  identityHash(
    cwd: string,
    name: string,
    context: MediaInspectionContext,
  ): Promise<MediaFileEvidence>;
  assertWorkspace(cwd: string, context: MediaInspectionContext): Promise<void>;
  container(
    cwd: string,
    context: MediaInspectionContext,
  ): Promise<'matroska' | 'webm' | undefined>;
  size(path: string, context: MediaInspectionContext): Promise<bigint>;
  faststart(cwd: string, context: MediaInspectionContext): Promise<boolean>;
  jpegDimensions(
    cwd: string,
    name: string,
    context: MediaInspectionContext,
  ): Promise<{ width: number; height: number }>;
}

export interface QualifiedMediaResult {
  readonly source: SourceTransferReceipt;
  readonly sourceEvidence: MediaFileEvidence;
  readonly playback: MediaFileEvidence;
  readonly thumbnail: MediaFileEvidence;
  readonly metadata: VideoMetadata;
  readonly playbackPath: string;
  readonly thumbnailPath: string;
  readonly playbackSize: bigint;
  readonly thumbnailSize: bigint;
}

/** Trusted internal port, not a public quota or reservation issuer. Caller must
 * hold dedicated allocations for 2 MP4 and 2 JPEG local coexistence plus remote
 * multipart/final coexistence, rounded allocation and bounded metadata. */
export interface MediaOutputAllocation {
  readonly mp4Bytes: bigint;
  readonly jpegBytes: bigint;
}

const qualifiedResults = new WeakSet<object>();

/** Internal process-local authority. Never restore from JSON/shape/boolean.
 * MediaRunner/MediaFiles and exclusive workspace ownership are trusted ports. */
export function assertMediaQualification(input: unknown): QualifiedMediaResult {
  if (!input || typeof input !== 'object' || !qualifiedResults.has(input))
    throw new Error('Unqualified media result');
  return input as QualifiedMediaResult;
}

function freezeMetadata<T extends object>(value: T): T {
  for (const child of Object.values(value)) {
    if (child && typeof child === 'object') freezeMetadata(child as object);
  }
  return Object.freeze(value);
}

/** Pure local media operation, NOT MediaProcessor. It cannot reserve/release,
 * download/upload, commit ready, perform cleanup or enable worker consumption.
 * Only a future trusted worker with a conservative pre-I/O budget may call it. */
export class MediaCore {
  private readonly pixelFormats: ReadonlySet<string>;
  constructor(
    private readonly runner: MediaRunner,
    private readonly files: MediaFiles,
    pixelFormats: ReadonlySet<string>,
  ) {
    this.pixelFormats = new Set(pixelFormats);
    if (!this.pixelFormats.has('yuv420p'))
      throw new Error('Qualified pixel formats required');
  }
  async normalize(
    input: {
      source: unknown;
      permit: SourceTransferPermit;
      claim: ExecutionClaim;
      outputAllocation: MediaOutputAllocation;
    },
    guard: MediaIoGuard,
    signal: AbortSignal,
  ): Promise<QualifiedMediaResult> {
    const mp4Bytes = input.outputAllocation?.mp4Bytes;
    const jpegBytes = input.outputAllocation?.jpegBytes;
    assertMediaOutputCeiling(mp4Bytes);
    assertMediaOutputCeiling(jpegBytes);
    const { source, permit } = input;
    const claim = snapshotExecution(input.claim);
    const initial: MediaInspectionContext = {
      guard,
      signal,
      deadline: mediaDeadline(90_000),
    };
    await checkInspection(initial);
    const originalReceipt = await assertCurrentSourceTransferReceipt(
      source,
      permit,
      claim,
    );
    const { cwd, receipt } = originalReceipt;
    await checkInspection(initial);
    await this.files.assertWorkspace(cwd, initial);
    await checkInspection(initial);
    // Admission/exclusive workspace ownership is held continuously by trusted
    // caller across source verification, child execution, qualification and
    // uploader capture. These checks detect stale identity, not hostile ABA.
    const sourceEvidence: MediaFileEvidence = Object.freeze({
      identity: receipt.identity,
      sha256: receipt.sha256,
    });
    const verifySource = async (context: MediaInspectionContext) => {
      await checkInspection(context);
      await assertCurrentSourceTransferReceipt(source, permit, claim);
      await checkInspection(context);
      assertSameFileEvidence(
        sourceEvidence,
        await this.files.identityHash(cwd, 'input.media', context),
      );
      await checkInspection(context);
      await assertCurrentSourceTransferReceipt(source, permit, claim);
      await checkInspection(context);
    };
    await verifySource(initial);
    const ebml = await this.files.container(cwd, initial);
    await checkInspection(initial);
    const original = await this.probe(
      cwd,
      false,
      guard,
      signal,
      initial.deadline - Date.now(),
      ebml,
    );
    await verifySource(initial);
    if (ebml && original.metadata.container !== ebml)
      throw new Error('Invalid media container');
    const duration = original.metadata.duration;
    const encode = buildEncodeCommand(
      cwd,
      original.videoStreamIndex,
      original.audioStreamIndex,
      original.metadata.rotation,
      duration,
      mp4Bytes,
    );
    const deadline = mediaDeadline(encode.timeoutMs);
    const inspection: MediaInspectionContext = { guard, signal, deadline };
    const remaining = () => {
      const time = deadline - Date.now();
      if (time <= 0) throw new MediaProcessError('TIMEOUT');
      return time;
    };
    await verifySource(inspection);
    await this.runner.run(deriveCommand(encode, remaining()), guard, signal);
    await verifySource(inspection);
    // Bind bytes BEFORE the first decode/probe/layout inspection, then verify
    // again after all qualification, including thumbnail extraction.
    const playbackEvidence = await this.files.identityHash(
      cwd,
      'playback.mp4',
      inspection,
    );
    // Saturation is conservatively a failed attempt even if FFmpeg exits zero:
    // a caught EFBIG must not turn a cap-sized partial into qualified media.
    if (
      playbackEvidence.identity.size <= 0n ||
      playbackEvidence.identity.size >= mp4Bytes
    )
      throw new Error('Invalid playback size');
    await checkInspection(inspection);
    await this.runner.run(buildDecodeCommand(cwd, remaining()), guard, signal);
    const playback = await this.probe(cwd, true, guard, signal, remaining());
    this.validatePlayback(original, playback);
    await checkInspection(inspection);
    if (!(await this.files.faststart(cwd, inspection)))
      throw new Error('Invalid MP4 layout');
    await checkInspection(inspection);
    const playbackSize = await this.files.size(
      join(cwd, 'playback.mp4'),
      inspection,
    );
    await checkInspection(inspection);
    if (playbackSize <= 0n) throw new Error('Empty media artifact');
    if (playbackSize !== playbackEvidence.identity.size)
      throw new Error('Media file evidence changed');
    const thumbnail = await this.thumbnail(
      cwd,
      playback.metadata.duration,
      playback,
      guard,
      signal,
      jpegBytes,
    );
    assertSameFileEvidence(
      playbackEvidence,
      await this.files.identityHash(cwd, 'playback.mp4', inspection),
    );
    await verifySource(inspection);
    await checkGuard(guard, signal);
    const metadata: VideoMetadata = {
      original: original.metadata,
      playback: playback.metadata,
    };
    if (Buffer.byteLength(JSON.stringify(metadata)) > 65_536)
      throw new Error('Invalid media metadata');
    const result = Object.freeze({
      metadata: freezeMetadata(metadata),
      source: receipt,
      sourceEvidence,
      playback: freezeMetadata(playbackEvidence),
      thumbnail: freezeMetadata(thumbnail.evidence),
      playbackPath: join(cwd, 'playback.mp4'),
      thumbnailPath: thumbnail.path,
      playbackSize,
      thumbnailSize: thumbnail.size,
    });
    qualifiedResults.add(result);
    return result;
  }
  private async probe(
    cwd: string,
    playback: boolean,
    guard: MediaIoGuard,
    signal: AbortSignal,
    budget = 90_000,
    ebml?: 'matroska' | 'webm',
  ): Promise<MediaProbeResult> {
    if (budget <= 0) throw new MediaProcessError('TIMEOUT');
    const deadline = mediaDeadline(budget);
    for (const timeout of [30_000, 60_000]) {
      const remaining = Math.min(timeout, deadline - Date.now());
      if (remaining <= 0) throw new MediaProcessError('TIMEOUT');
      try {
        const result = await this.runner.run(
          buildProbeCommand(cwd, remaining, playback),
          guard,
          signal,
        );
        return parseMediaProbe(result.stdout, this.pixelFormats, ebml);
      } catch (error) {
        // Only a timed-out child with CONFIRMED close is eligible for retry.
        if (
          !(error instanceof MediaProcessError) ||
          error.code !== 'TIMEOUT' ||
          timeout === 60_000 ||
          signal.aborted
        )
          throw error;
      }
    }
    throw new MediaProcessError('TIMEOUT');
  }
  private validatePlayback(
    original: MediaProbeResult,
    output: MediaProbeResult,
  ): void {
    const value = output.metadata;
    const tolerance = Math.max(
      0.1,
      (2 * original.metadata.frameRate.denominator) /
        original.metadata.frameRate.numerator,
    );
    if (
      output.streamCount !== (original.metadata.audio === null ? 1 : 2) ||
      value.container !== 'mp4' ||
      value.videoCodec !== 'h264' ||
      value.pixelFormat !== 'yuv420p' ||
      value.rotation !== 0 ||
      value.sampleAspectRatio.numerator !== 1 ||
      value.sampleAspectRatio.denominator !== 1 ||
      value.width % 2 !== 0 ||
      value.height % 2 !== 0 ||
      output.fieldOrder !== 'progressive' ||
      !['Baseline', 'Main', 'High'].includes(output.h264Profile ?? '') ||
      Math.abs(original.metadata.duration - value.duration) > tolerance ||
      (original.metadata.audio === null) !== (value.audio === null) ||
      (value.audio &&
        (value.audio.codec !== 'aac' ||
          value.audio.channels !== 2 ||
          output.aacProfile !== 'LC'))
    )
      throw new Error('Invalid normalized playback');
    const width = original.metadata.displayWidth,
      height = original.metadata.displayHeight;
    if (
      Math.abs(value.width - width) > 2 ||
      Math.abs(value.height - height) > 2
    )
      throw new Error('Invalid normalized geometry');
    for (const field of [
      'colorSpace',
      'colorTransfer',
      'colorPrimaries',
    ] as const) {
      if (
        original.metadata[field] !== null &&
        value[field] !== original.metadata[field]
      )
        throw new Error('Invalid normalized color evidence');
    }
  }
  private async thumbnail(
    cwd: string,
    duration: number,
    playback: MediaProbeResult,
    guard: MediaIoGuard,
    signal: AbortSignal,
    ceilingBytes: bigint,
  ): Promise<{ path: string; size: bigint; evidence: MediaFileEvidence }> {
    const deadline = mediaDeadline(30_000);
    const inspection: MediaInspectionContext = { guard, signal, deadline };
    const remaining = () => {
      const time = deadline - Date.now();
      if (time <= 0) throw new MediaProcessError('TIMEOUT');
      return time;
    };
    for (const fallback of [false, true]) {
      const name = fallback ? 'thumbnail-fallback.jpg' : 'thumbnail.jpg';
      await this.runner.run(
        buildThumbnailCommand(
          cwd,
          duration,
          fallback,
          remaining(),
          ceilingBytes,
        ),
        guard,
        signal,
      );
      await checkInspection(inspection);
      let size: bigint;
      try {
        size = await this.files.size(join(cwd, name), inspection);
      } catch (error) {
        await checkInspection(inspection);
        if (!fallback && isMissing(error)) continue;
        throw error;
      }
      await checkInspection(inspection);
      if (size === 0n && !fallback) continue;
      if (size <= 0n || size >= ceilingBytes || size > 2_097_152n)
        throw new Error('Invalid thumbnail size');
      const evidence = await this.files.identityHash(cwd, name, inspection);
      await checkInspection(inspection);
      if (evidence.identity.size !== size)
        throw new Error('Media file evidence changed');
      const dimensions = await this.files.jpegDimensions(cwd, name, inspection);
      await checkInspection(inspection);
      const source = playback.metadata;
      if (
        dimensions.width > Math.min(640, source.width) ||
        dimensions.height > Math.min(360, source.height) ||
        Math.abs(
          dimensions.width / dimensions.height - source.width / source.height,
        ) >
          2 / dimensions.height
      )
        throw new Error('Invalid thumbnail geometry');
      await this.runner.run(
        buildDecodeCommand(cwd, remaining(), name),
        guard,
        signal,
      );
      assertSameFileEvidence(
        evidence,
        await this.files.identityHash(cwd, name, inspection),
      );
      await checkInspection(inspection);
      return { path: join(cwd, name), size, evidence };
    }
    throw new Error('No decodable thumbnail');
  }
}
