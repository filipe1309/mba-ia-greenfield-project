import type { MediaMetadata } from '../videos/video-metadata';

export interface MediaProbeResult {
  metadata: MediaMetadata;
  videoStreamIndex: number;
  audioStreamIndex: number | null;
  /** Nonpersisted evidence: includes attachments/data and unselected streams. */
  streamCount: number;
  attachedPicture: boolean;
  h264Profile: 'Baseline' | 'Main' | 'High' | 'unsupported' | null;
  h264Level: number | null;
  fieldOrder: 'progressive' | 'interlaced' | 'unknown';
  videoBitRate: number | null;
  aacProfile: 'LC' | 'unsupported' | null;
  hdr: boolean | 'unknown';
  colorEvidenceComplete: boolean;
}

function invalid(): never {
  throw new Error('Invalid media probe');
}
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid();
  return value as Record<string, unknown>;
}
function positive(value: unknown, integer = false): number {
  if (
    typeof value !== 'number' &&
    (typeof value !== 'string' || !/^\d+(?:\.\d+)?$/.test(value))
  )
    invalid();
  const parsed = Number(value);
  if (
    !Number.isFinite(parsed) ||
    parsed <= 0 ||
    (integer && !Number.isSafeInteger(parsed))
  )
    invalid();
  return parsed;
}
function index(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0)
    invalid();
  return value;
}
function fraction(value: unknown, separator: ':' | '/') {
  if (typeof value !== 'string') invalid();
  const parts = value.split(separator);
  if (parts.length !== 2) invalid();
  const numerator = positive(parts[0], true);
  const denominator = positive(parts[1], true);
  let a = BigInt(numerator),
    b = BigInt(denominator);
  while (b !== 0n) {
    const remainder = a % b;
    a = b;
    b = remainder;
  }
  return {
    numerator: Number(BigInt(numerator) / a),
    denominator: Number(BigInt(denominator) / a),
  };
}
function optionalEnum<T extends string>(
  value: unknown,
  values: readonly T[],
): T | null {
  return typeof value === 'string' && values.includes(value as T)
    ? (value as T)
    : null;
}
function rotation(
  stream: Record<string, unknown>,
  sides: Record<string, unknown>[],
): number {
  const matrices = sides.filter(
    (side) => side.side_data_type === 'Display Matrix',
  );
  if (matrices.length > 1) invalid();
  const tags = stream.tags === undefined ? {} : record(stream.tags);
  const matrix = matrices[0];
  let coefficientAngle: number | undefined;
  if (matrix) {
    if (typeof matrix.displaymatrix !== 'string') invalid();
    const rows = matrix.displaymatrix.trim().split('\n');
    if (rows.length !== 3) invalid();
    const numbers = rows.flatMap((row) => {
      const match =
        /^\s*[0-9a-fA-F]{8}:\s+(-?\d+)\s+(-?\d+)\s+(-?\d+)\s*$/.exec(row);
      if (!match) invalid();
      return match.slice(1).map(Number);
    });
    const [a, b, u, c, d, v, x, y, w] = numbers;
    if (
      u !== 0 ||
      v !== 0 ||
      x !== 0 ||
      y !== 0 ||
      w !== 1_073_741_824 ||
      ![a, b, c, d].every((value) => [-65_536, 0, 65_536].includes(value)) ||
      a * d - b * c !== 65_536 ** 2 ||
      a * a + b * b !== 65_536 ** 2 ||
      c * c + d * d !== 65_536 ** 2
    )
      invalid();
    // FFmpeg 5.1.9 av_display_rotation_get reports -atan2(b, a).
    coefficientAngle = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  }
  const raw = matrix ? matrix.rotation : (tags.rotate ?? 0);
  if (
    typeof raw !== 'number' &&
    (typeof raw !== 'string' || !/^-?\d+(?:\.\d+)?$/.test(raw))
  )
    invalid();
  // ffprobe display matrix uses counter-clockwise; legacy rotate tags clockwise.
  const angle = Number(raw) * (matrix ? -1 : 1);
  if (!Number.isFinite(angle)) invalid();
  const normalized = ((angle % 360) + 360) % 360;
  // Arbitrary/sheared matrices need a qualified transform, not silent rounding.
  if (![0, 90, 180, 270].includes(normalized)) invalid();
  if (coefficientAngle !== undefined && normalized !== coefficientAngle)
    invalid();
  return normalized;
}

/** Parse untrusted ffprobe JSON; never persist tags, URLs or the raw document. */
export function parseMediaProbe(
  json: string,
  pixelFormats: ReadonlySet<string>,
  ebmlContainer?: 'matroska' | 'webm',
): MediaProbeResult {
  if (Buffer.byteLength(json) > 1_048_576) invalid();
  let decoded: unknown;
  try {
    decoded = JSON.parse(json) as unknown;
  } catch {
    invalid();
  }
  const doc = record(decoded);
  const format = record(doc.format);
  if (!Array.isArray(doc.streams)) invalid();
  const streams = doc.streams.map(record);
  const videos = streams.filter(
    (stream) =>
      stream.codec_type === 'video' &&
      record(stream.disposition).attached_pic === 0,
  );
  if (!videos.length) invalid();
  const video = videos[0];
  const audios = streams.filter((stream) => stream.codec_type === 'audio');
  const audio = audios[0];
  const codec = optionalEnum(video.codec_name, [
    'h264',
    'hevc',
    'vp8',
    'vp9',
  ] as const);
  if (!codec) invalid();
  const tags = format.tags === undefined ? {} : record(format.tags);
  let container: MediaMetadata['container'];
  if (format.format_name === 'mov,mp4,m4a,3gp,3g2,mj2') {
    if (tags.major_brand === 'qt  ') container = 'mov';
    else if (
      typeof tags.major_brand === 'string' &&
      /^(?:isom|iso[2-9]|mp4[12]|avc1|M4V |MSNV|dash)$/.test(tags.major_brand)
    )
      container = 'mp4';
    else invalid();
  } else if (format.format_name === 'matroska,webm') {
    // ffprobe exposes a shared demuxer, NOT the actual EBML doctype.
    if (!ebmlContainer) invalid();
    container = ebmlContainer;
  } else invalid();
  const duration = positive(video.duration ?? format.duration);
  const width = positive(video.width, true),
    height = positive(video.height, true);
  const sar = fraction(video.sample_aspect_ratio, ':');
  const frameRate = fraction(video.avg_frame_rate, '/');
  const pixelFormat = video.pix_fmt;
  if (
    typeof pixelFormat !== 'string' ||
    !/^[a-z0-9_]{1,32}$/.test(pixelFormat) ||
    !pixelFormats.has(pixelFormat)
  )
    invalid();
  const sides =
    video.side_data_list === undefined
      ? []
      : Array.isArray(video.side_data_list)
        ? video.side_data_list.map(record)
        : invalid();
  const colorSpace = optionalEnum(video.color_space, [
    'bt709',
    'bt470bg',
    'smpte170m',
    'bt2020nc',
    'bt2020c',
    'rgb',
  ] as const);
  const colorTransfer = optionalEnum(video.color_transfer, [
    'bt709',
    'smpte170m',
    'iec61966-2-1',
    'linear',
    'smpte2084',
    'arib-std-b67',
  ] as const);
  const colorPrimaries = optionalEnum(video.color_primaries, [
    'bt709',
    'bt470bg',
    'smpte170m',
    'bt2020',
  ] as const);
  const hdr =
    colorTransfer === 'smpte2084' ||
    colorTransfer === 'arib-std-b67' ||
    sides.some(
      (side) =>
        typeof side.side_data_type === 'string' &&
        /Mastering display|Content light|DOVI|HDR/i.test(side.side_data_type),
    );
  if (hdr) invalid();
  const fieldOrder =
    video.field_order === 'progressive'
      ? 'progressive'
      : ['tt', 'bb', 'tb', 'bt'].includes(String(video.field_order))
        ? 'interlaced'
        : 'unknown';
  if (fieldOrder === 'interlaced') invalid();
  const angle = rotation(video, sides);
  const squareWidth = Math.round((width * sar.numerator) / sar.denominator);
  if (!Number.isSafeInteger(squareWidth) || squareWidth <= 0) invalid();
  let audioMetadata: MediaMetadata['audio'] = null;
  if (audio) {
    const audioCodec =
      typeof audio.codec_name === 'string' &&
      /^pcm_[a-z0-9_]+$/.test(audio.codec_name)
        ? 'pcm'
        : optionalEnum(audio.codec_name, ['aac', 'opus', 'vorbis'] as const);
    if (!audioCodec) invalid();
    audioMetadata = {
      codec: audioCodec,
      channels: positive(audio.channels, true),
      sampleRate: positive(audio.sample_rate, true),
    };
  }
  const metadata: MediaMetadata = {
    container,
    videoCodec: codec,
    width,
    height,
    displayWidth: angle === 90 || angle === 270 ? height : squareWidth,
    displayHeight: angle === 90 || angle === 270 ? squareWidth : height,
    rotation: angle,
    sampleAspectRatio: sar,
    frameRate,
    duration,
    pixelFormat,
    colorSpace,
    colorTransfer,
    colorPrimaries,
    audio: audioMetadata,
  };
  const result: MediaProbeResult = {
    metadata,
    videoStreamIndex: index(video.index),
    audioStreamIndex: audio ? index(audio.index) : null,
    streamCount: streams.length,
    attachedPicture: false,
    h264Profile:
      codec !== 'h264'
        ? null
        : (optionalEnum(video.profile, ['Baseline', 'Main', 'High'] as const) ??
          'unsupported'),
    h264Level:
      video.level === undefined || video.level === -99
        ? null
        : positive(video.level, true),
    fieldOrder,
    videoBitRate:
      video.bit_rate === undefined || video.bit_rate === 'N/A'
        ? null
        : positive(video.bit_rate),
    aacProfile:
      audioMetadata?.codec !== 'aac'
        ? null
        : audio?.profile === 'LC'
          ? 'LC'
          : 'unsupported',
    hdr: colorTransfer ? false : 'unknown',
    colorEvidenceComplete:
      colorSpace !== null && colorTransfer !== null && colorPrimaries !== null,
  };
  if (Buffer.byteLength(JSON.stringify(result)) > 65_536) invalid();
  return result;
}
