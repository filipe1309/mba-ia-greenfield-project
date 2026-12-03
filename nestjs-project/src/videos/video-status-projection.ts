import type { MediaMetadata, VideoMetadata } from './video-metadata';
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function positive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}
function oneOf(value: unknown, values: readonly string[]): value is string {
  return typeof value === 'string' && values.includes(value);
}
function rational(value: unknown): boolean {
  return (
    record(value) &&
    positive(value.numerator) &&
    positive(value.denominator) &&
    Number.isSafeInteger(value.numerator) &&
    Number.isSafeInteger(value.denominator)
  );
}
function validMedia(value: unknown): value is MediaMetadata {
  if (!record(value)) return false;
  return (
    oneOf(value.container, ['mp4', 'mov', 'matroska', 'webm']) &&
    oneOf(value.videoCodec, ['h264', 'hevc', 'vp8', 'vp9']) &&
    ['width', 'height', 'displayWidth', 'displayHeight'].every(
      (key) => positive(value[key]) && Number.isSafeInteger(value[key]),
    ) &&
    [0, 90, 180, 270].includes(Number(value.rotation)) &&
    typeof value.rotation === 'number' &&
    rational(value.sampleAspectRatio) &&
    rational(value.frameRate) &&
    positive(value.duration) &&
    typeof value.pixelFormat === 'string' &&
    /^[a-z0-9_]{1,64}$/.test(value.pixelFormat) &&
    (value.colorSpace === null ||
      oneOf(value.colorSpace, [
        'bt709',
        'bt470bg',
        'smpte170m',
        'bt2020nc',
        'bt2020c',
        'rgb',
      ])) &&
    (value.colorTransfer === null ||
      oneOf(value.colorTransfer, [
        'bt709',
        'smpte170m',
        'iec61966-2-1',
        'linear',
        'smpte2084',
        'arib-std-b67',
      ])) &&
    (value.colorPrimaries === null ||
      oneOf(value.colorPrimaries, [
        'bt709',
        'bt470bg',
        'smpte170m',
        'bt2020',
      ])) &&
    (value.audio === null ||
      (record(value.audio) &&
        oneOf(value.audio.codec, ['aac', 'pcm', 'opus', 'vorbis']) &&
        positive(value.audio.channels) &&
        Number.isSafeInteger(value.audio.channels) &&
        positive(value.audio.sampleRate) &&
        Number.isSafeInteger(value.audio.sampleRate)))
  );
}
// Construct a new closed object; never spread persisted JSON or private columns.
function media(value: MediaMetadata): MediaMetadata {
  return {
    container: value.container,
    videoCodec: value.videoCodec,
    width: value.width,
    height: value.height,
    displayWidth: value.displayWidth,
    displayHeight: value.displayHeight,
    rotation: value.rotation,
    sampleAspectRatio: {
      numerator: value.sampleAspectRatio.numerator,
      denominator: value.sampleAspectRatio.denominator,
    },
    frameRate: {
      numerator: value.frameRate.numerator,
      denominator: value.frameRate.denominator,
    },
    duration: value.duration,
    pixelFormat: value.pixelFormat,
    colorSpace: value.colorSpace,
    colorTransfer: value.colorTransfer,
    colorPrimaries: value.colorPrimaries,
    audio: value.audio
      ? {
          codec: value.audio.codec,
          channels: value.audio.channels,
          sampleRate: value.audio.sampleRate,
        }
      : null,
  };
}
export function projectMetadata(value: unknown): VideoMetadata | null {
  if (
    !record(value) ||
    !validMedia(value.original) ||
    (value.playback !== null && !validMedia(value.playback))
  )
    return null;
  // Persisted JSONB is finite/acyclic; guard malformed callers without leaking it.
  try {
    if (Buffer.byteLength(JSON.stringify(value), 'utf8') > 65536) return null;
  } catch {
    return null;
  }
  return {
    original: media(value.original),
    playback: value.playback === null ? null : media(value.playback),
  };
}
