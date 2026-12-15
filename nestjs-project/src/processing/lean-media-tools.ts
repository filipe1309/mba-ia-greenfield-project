import { Injectable } from '@nestjs/common';
import { PHASE03_DEFAULTS as defaults } from '../config/phase03.constants';
import {
  buildDecodeCommand,
  buildEncodeCommand,
  buildProbeCommand,
  buildThumbnailCommand,
} from '../media/media-commands';
import { LocalMediaFiles } from '../media/media-files';
import { MediaProcess, type MediaIoGuard } from '../media/media-process';
import { parseMediaProbe } from '../media/media-probe';
import type { MediaMetadata, VideoMetadata } from '../videos/video-metadata';

const reserve = 1_073_741_824n;
const jpeg = BigInt(defaults.thumbnailMaxBytes);

/** Conservative instantaneous preflight, NOT a filesystem quota or CRF bound.
 * Leave input space, local/remote copies and faststart headroom, JPEGs and 1GiB free.
 * Shared writers may still exhaust disk; monitor and fail/retry in that case. */
export function resourceBudget(
  scratchFree: bigint,
  storageFree: bigint,
  inputBytes: bigint,
): bigint {
  if (inputBytes <= 0n || inputBytes > BigInt(defaults.maxUploadBytes))
    throw new Error('Invalid media input size');
  // Use the combined projection on BOTH paths even if they are aliases. This
  // deliberately sacrifices capacity rather than double-counting shared free
  // bytes: 3 local output allowances + 2 remote multipart/final allowances.
  const local = (scratchFree - inputBytes - reserve - 2n * jpeg) / 5n;
  const remote = (storageFree - inputBytes - reserve - 2n * jpeg) / 5n;
  const available = local < remote ? local : remote;
  if (available < 1_048_576n) throw new Error('Insufficient media disk space');
  // S3's multipart geometry also has a hard maximum of 10,000 parts.
  const multipartMaximum = BigInt(defaults.partSizeBytes) * 10_000n;
  return available < multipartMaximum ? available : multipartMaximum;
}

export function playbackMatchesSchema(media: MediaMetadata): boolean {
  return (
    media.container === 'mp4' &&
    media.videoCodec === 'h264' &&
    media.pixelFormat === 'yuv420p' &&
    media.rotation === 0 &&
    media.sampleAspectRatio.numerator === 1 &&
    media.sampleAspectRatio.denominator === 1 &&
    media.width % 2 === 0 &&
    media.height % 2 === 0 &&
    media.width === media.displayWidth &&
    media.height === media.displayHeight &&
    (!media.audio ||
      (media.audio.codec === 'aac' && [1, 2].includes(media.audio.channels))) &&
    (media.colorTransfer === null ||
      ['bt709', 'smpte170m', 'iec61966-2-1', 'linear'].includes(
        media.colorTransfer,
      ))
  );
}

export interface LeanWorkspace {
  cwd: string;
  inputBytes: number;
  outputBytes: bigint;
  etag: string;
  sessionId: string;
}
export class UnsupportedLeanMedia extends Error {
  constructor() {
    super('Unsupported media');
  }
}

@Injectable()
export class LeanMediaTools {
  constructor(
    private readonly runner: MediaProcess,
    private readonly files: LocalMediaFiles,
  ) {}

  async process(
    workspace: LeanWorkspace,
    signal: AbortSignal,
    guard: MediaIoGuard,
  ): Promise<{
    metadata: VideoMetadata;
    playbackBytes: number;
    thumbnailBytes: number;
  }> {
    const cwd = workspace.cwd;
    const context = { signal, guard, deadline: Date.now() + 86_400_000 };
    await this.files.assertWorkspace(cwd, context);
    const probe = await this.runner.run(
      buildProbeCommand(cwd, 60_000),
      guard,
      signal,
    );
    const container = await this.files.container(cwd, context);
    // Explicit supported input formats, not a deployment qualification flag.
    // Parser also applies its closed codec/container/metadata validation.
    const pixelFormats = new Set([
      'yuv420p',
      'yuvj420p',
      'yuv422p',
      'yuvj422p',
      'yuv444p',
      'yuvj444p',
      'yuv420p10le',
      'yuv422p10le',
      'yuv444p10le',
      'yuv420p12le',
      'nv12',
      'gbrp',
      'gbrp10le',
    ]);
    let original: ReturnType<typeof parseMediaProbe>;
    try {
      original = parseMediaProbe(probe.stdout, pixelFormats, container);
    } catch {
      throw new UnsupportedLeanMedia();
    }
    await this.runner.run(
      buildEncodeCommand(
        cwd,
        original.videoStreamIndex,
        original.audioStreamIndex,
        original.metadata.rotation,
        original.metadata.duration,
        workspace.outputBytes,
      ),
      guard,
      signal,
    );
    const playbackBytes = await this.files.size(`${cwd}/playback.mp4`, context);
    if (playbackBytes <= 0n || playbackBytes >= workspace.outputBytes)
      throw new Error('Media output allocation exhausted');
    const playbackProbe = await this.runner.run(
      buildProbeCommand(cwd, 60_000, true),
      guard,
      signal,
    );
    const playback = parseMediaProbe(
      playbackProbe.stdout,
      pixelFormats,
    ).metadata;
    if (
      !playbackMatchesSchema(playback) ||
      !(await this.files.faststart(cwd, context))
    )
      throw new Error('Invalid playback');
    await this.runner.run(
      buildThumbnailCommand(cwd, playback.duration, true, 30_000, jpeg),
      guard,
      signal,
    );
    const thumbnailBytes = await this.files.size(
      `${cwd}/thumbnail-fallback.jpg`,
      context,
    );
    if (thumbnailBytes <= 0n || thumbnailBytes >= jpeg)
      throw new Error('Invalid thumbnail size');
    await this.files.jpegDimensions(cwd, 'thumbnail-fallback.jpg', context);
    await this.runner.run(
      buildDecodeCommand(cwd, 30_000, 'thumbnail-fallback.jpg'),
      guard,
      signal,
    );
    return {
      metadata: { original: original.metadata, playback },
      playbackBytes: Number(playbackBytes),
      thumbnailBytes: Number(thumbnailBytes),
    };
  }
}
