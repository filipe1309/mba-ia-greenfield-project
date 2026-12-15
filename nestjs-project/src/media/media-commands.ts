import { isAbsolute, normalize, join } from 'node:path';

export interface MediaCommand {
  readonly kind: 'probe' | 'encode' | 'decode' | 'thumbnail' | 'decode-jpeg';
  readonly executable: '/usr/bin/ffprobe' | '/usr/bin/ffmpeg';
  readonly args: readonly string[];
  readonly cwd: string;
  readonly timeoutMs: number;
  /** Dedicated per-file allocation from a trusted pre-I/O admission owner.
   * Never inferred from input length or CRF; not a total filesystem bound. */
  readonly fileSizeCeilingBytes?: bigint;
}
const issued = new WeakSet<MediaCommand>();
const uuid =
  /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export function buildAttemptDirectory(
  root: string,
  videoId: string,
  generation: number,
  fence: string,
  token: string,
): string {
  directory(root);
  if (
    !uuid.test(videoId) ||
    !uuid.test(token) ||
    !Number.isSafeInteger(generation) ||
    generation <= 0 ||
    generation > 2_147_483_647 ||
    !/^[1-9]\d{0,18}$/.test(fence) ||
    BigInt(fence) > 9_223_372_036_854_775_807n
  )
    throw new Error('Invalid media attempt');
  return join(root, videoId, `g${generation}`, `f${fence}-${token}`);
}
function directory(cwd: string): void {
  if (
    !isAbsolute(cwd) ||
    normalize(cwd) !== cwd ||
    cwd === '/' ||
    !/^\/[a-zA-Z0-9_./-]+$/.test(cwd) ||
    cwd.split('/').includes('..')
  )
    throw new Error('Invalid media directory');
}
function command(
  kind: MediaCommand['kind'],
  cwd: string,
  timeoutMs: number,
  args: string[],
  fileSizeCeilingBytes?: bigint,
): MediaCommand {
  directory(cwd);
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0)
    throw new Error('Invalid media deadline');
  if (kind === 'encode' || kind === 'thumbnail')
    assertMediaOutputCeiling(fileSizeCeilingBytes);
  const value = Object.freeze({
    kind,
    cwd,
    timeoutMs,
    fileSizeCeilingBytes,
    executable:
      kind === 'probe'
        ? ('/usr/bin/ffprobe' as const)
        : ('/usr/bin/ffmpeg' as const),
    args: Object.freeze(args),
  });
  issued.add(value);
  return value;
}
export function assertMediaCommand(value: MediaCommand): void {
  if (!issued.has(value)) throw new Error('Untrusted media command');
}
/** Trusted factory only: preserve the exact immutable argv/cap and never
 * extend a deadline. Copies/proxies/serialized command shapes are not issued. */
export function deriveCommand(
  value: MediaCommand,
  timeoutMs: number,
): MediaCommand {
  assertMediaCommand(value);
  if (
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs <= 0 ||
    timeoutMs > value.timeoutMs
  )
    throw new Error('Invalid media deadline');
  const derived = Object.freeze({ ...value, timeoutMs });
  issued.add(derived);
  return derived;
}
export function assertMediaOutputCeiling(
  value: unknown,
): asserts value is bigint {
  if (
    typeof value !== 'bigint' ||
    value <= 0n ||
    value > 9_223_372_036_854_775_807n
  )
    throw new Error('Explicit media output allocation required');
}
const input = [
  '-protocol_whitelist',
  'file',
  '-format_whitelist',
  'mov,matroska,webm',
  '-threads',
  '2',
];
const base = [
  '-hide_banner',
  '-nostdin',
  '-v',
  'error',
  '-xerror',
  '-n',
  '-filter_threads',
  '1',
  '-filter_complex_threads',
  '1',
];
const progress = ['-progress', 'pipe:1', '-nostats'];
export function buildProbeCommand(
  cwd: string,
  timeoutMs: number,
  playback = false,
): MediaCommand {
  return command('probe', cwd, timeoutMs, [
    '-v',
    'error',
    ...input,
    '-print_format',
    'json',
    '-show_entries',
    'format=format_name,duration:format_tags=major_brand:stream=index,codec_type,codec_name,width,height,pix_fmt,sample_aspect_ratio,avg_frame_rate,duration,field_order,profile,level,bit_rate,color_space,color_transfer,color_primaries,channels,sample_rate:stream_disposition=attached_pic:stream_tags=rotate:stream_side_data',
    playback ? 'playback.mp4' : 'input.media',
  ]);
}
export function buildEncodeCommand(
  cwd: string,
  video: number,
  audio: number | null,
  rotation: number,
  duration: number,
  ceilingBytes: bigint,
): MediaCommand {
  if (
    ![0, 90, 180, 270].includes(rotation) ||
    !Number.isSafeInteger(video) ||
    video < 0 ||
    (audio !== null && (!Number.isSafeInteger(audio) || audio < 0)) ||
    !Number.isFinite(duration) ||
    duration <= 0
  )
    throw new Error('Invalid encode metadata');
  const transform =
    rotation === 90
      ? 'transpose=clock,'
      : rotation === 270
        ? 'transpose=cclock,'
        : rotation === 180
          ? 'hflip,vflip,'
          : '';
  // Square pixels before explicit rotation; round/pad to even H264 dimensions.
  const filters = `scale=w='max(1,round(iw*sar))':h=ih,setsar=1,${transform}pad=ceil(iw/2)*2:ceil(ih/2)*2,format=yuv420p`;
  return command(
    'encode',
    cwd,
    Math.ceil(Math.max(600, 20 * duration) * 1000),
    [
      ...base,
      ...input,
      '-noautorotate',
      '-i',
      'input.media',
      '-map',
      `0:${video}`,
      ...(audio === null
        ? ['-an']
        : [
            '-map',
            `0:${audio}`,
            '-c:a',
            'aac',
            '-profile:a',
            'aac_low',
            '-b:a',
            '128k',
            '-ac',
            '2',
          ]),
      '-map_metadata',
      '-1',
      '-map_chapters',
      '-1',
      '-sn',
      '-dn',
      '-vf',
      filters,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '23',
      '-pix_fmt',
      'yuv420p',
      '-threads:v',
      '2',
      '-threads:a',
      '2',
      '-metadata:s:v:0',
      'rotate=0',
      '-movflags',
      '+faststart',
      ...progress,
      '-f',
      'mp4',
      'playback.mp4',
    ],
    ceilingBytes,
  );
}
export function buildDecodeCommand(
  cwd: string,
  timeoutMs: number,
  jpeg?: string,
): MediaCommand {
  if (
    jpeg !== undefined &&
    !['thumbnail.jpg', 'thumbnail-fallback.jpg'].includes(jpeg)
  )
    throw new Error('Invalid JPEG path');
  return command(jpeg ? 'decode-jpeg' : 'decode', cwd, timeoutMs, [
    ...base,
    '-abort_on',
    'empty_output_stream',
    ...(jpeg
      ? [
          '-protocol_whitelist',
          'file',
          '-f',
          'image2',
          '-pattern_type',
          'none',
          '-c:v',
          'mjpeg',
          '-threads',
          '2',
        ]
      : input),
    '-i',
    jpeg ?? 'playback.mp4',
    '-map',
    '0:v:0',
    ...(jpeg ? [] : ['-map', '0:a:0?']),
    '-threads',
    '2',
    ...progress,
    '-f',
    'null',
    '-',
  ]);
}
export function buildThumbnailCommand(
  cwd: string,
  duration: number,
  fallback: boolean,
  timeoutMs: number,
  ceilingBytes: bigint,
): MediaCommand {
  if (!Number.isFinite(duration) || duration <= 0)
    throw new Error('Invalid thumbnail duration');
  return command(
    'thumbnail',
    cwd,
    timeoutMs,
    [
      ...base,
      ...input,
      '-i',
      'playback.mp4',
      ...(fallback ? [] : ['-ss', String(Math.min(1, duration / 2))]),
      '-map',
      '0:v:0',
      '-an',
      '-sn',
      '-dn',
      '-vf',
      "scale=w='min(iw,640)':h='min(ih,360)':force_original_aspect_ratio=decrease,setsar=1",
      '-frames:v',
      '1',
      '-c:v',
      'mjpeg',
      '-threads',
      '2',
      '-q:v',
      '3',
      ...progress,
      '-f',
      'image2',
      fallback ? 'thumbnail-fallback.jpg' : 'thumbnail.jpg',
    ],
    ceilingBytes,
  );
}
