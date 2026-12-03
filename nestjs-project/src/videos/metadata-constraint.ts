// Persistence validation only; probe parsing and media qualification are later SIs.
const MEDIA_FIELDS = [
  'container',
  'videoCodec',
  'width',
  'height',
  'displayWidth',
  'displayHeight',
  'rotation',
  'sampleAspectRatio',
  'frameRate',
  'duration',
  'pixelFormat',
  'colorSpace',
  'colorTransfer',
  'colorPrimaries',
  'audio',
];
const SAFE_INTEGER = '9007199254740991';

function keys(value: string, fields: string[]): string {
  const allowed = `ARRAY[${fields.map((field) => `'${field}'`).join(',')}]`;
  return `jsonb_typeof(${value}) = 'object' AND ${value} ?& ${allowed} AND ${value} - ${allowed} = '{}'::jsonb`;
}

function positiveNumber(value: string, integer: boolean): string {
  const numeric = `(${value}::text)::numeric`;
  return `CASE WHEN jsonb_typeof(${value}) = 'number' THEN ${numeric} > 0 AND ${numeric} <= ${integer ? SAFE_INTEGER : '1.7976931348623157e308'}${integer ? ` AND trunc(${numeric}) = ${numeric}` : ''} ELSE false END`;
}

function fraction(value: string): string {
  const numerator = `(${value}->'numerator')`;
  const denominator = `(${value}->'denominator')`;
  return `(${keys(value, ['numerator', 'denominator'])} AND CASE WHEN ${positiveNumber(numerator, true)} AND ${positiveNumber(denominator, true)} THEN gcd((${numerator}::text)::numeric, (${denominator}::text)::numeric) = 1 ELSE false END)`;
}

function enumeration(
  value: string,
  options: string[],
  nullable = false,
): string {
  return `(${nullable ? `${value} = 'null'::jsonb OR ` : ''}(${value} #>> '{}') IN (${options.map((option) => `'${option}'`).join(',')}))`;
}

function side(value: string): string {
  const field = (name: string) => `(${value}->'${name}')`;
  const rotation = `(${field('rotation')}::text)::numeric`;
  const audio = field('audio');
  return `(${keys(value, MEDIA_FIELDS)}
    AND ${enumeration(field('container'), ['mp4', 'mov', 'matroska', 'webm'])}
    AND ${enumeration(field('videoCodec'), ['h264', 'hevc', 'vp8', 'vp9'])}
    AND ${['width', 'height', 'displayWidth', 'displayHeight'].map((name) => positiveNumber(field(name), true)).join(' AND ')}
    AND ${positiveNumber(field('duration'), false)}
    AND CASE WHEN jsonb_typeof(${field('rotation')}) = 'number' THEN ${rotation} >= 0 AND ${rotation} < 360 ELSE false END
    AND ${fraction(field('sampleAspectRatio'))} AND ${fraction(field('frameRate'))}
    AND jsonb_typeof(${field('pixelFormat')}) = 'string' AND (${field('pixelFormat')} #>> '{}') ~ '^[a-z0-9_]{1,32}$'
    AND ${enumeration(field('colorSpace'), ['bt709', 'bt470bg', 'smpte170m', 'bt2020nc', 'bt2020c', 'rgb'], true)}
    AND ${enumeration(field('colorTransfer'), ['bt709', 'smpte170m', 'iec61966-2-1', 'linear', 'smpte2084', 'arib-std-b67'], true)}
    AND ${enumeration(field('colorPrimaries'), ['bt709', 'bt470bg', 'smpte170m', 'bt2020'], true)}
    AND (${audio} = 'null'::jsonb OR (${keys(audio, ['codec', 'channels', 'sampleRate'])}
      AND ${enumeration(`(${audio}->'codec')`, ['aac', 'pcm', 'opus', 'vorbis'])}
      AND ${positiveNumber(`(${audio}->'channels')`, true)} AND ${positiveNumber(`(${audio}->'sampleRate')`, true)})))`;
}

function playback(value: string): string {
  const field = (name: string) => `(${value}->'${name}')`;
  // Only observable public fields: profiles/field-order/faststart remain probe work.
  return `(${side(value)}
    AND ${field('container')} = '"mp4"'::jsonb
    AND ${field('videoCodec')} = '"h264"'::jsonb
    AND ${field('pixelFormat')} = '"yuv420p"'::jsonb
    AND ${field('rotation')} = '0'::jsonb
    AND ${field('sampleAspectRatio')} = '{"numerator":1,"denominator":1}'::jsonb
    AND ${['width', 'height'].map((name) => `CASE WHEN ${positiveNumber(field(name), true)} THEN mod((${field(name)}::text)::numeric, 2) = 0 ELSE false END`).join(' AND ')}
    AND ${field('displayWidth')} = ${field('width')} AND ${field('displayHeight')} = ${field('height')}
    AND (${field('audio')} = 'null'::jsonb OR ((${field('audio')}->'codec') = '"aac"'::jsonb AND (${field('audio')}->'channels') IN ('1'::jsonb,'2'::jsonb)))
    AND ${enumeration(field('colorTransfer'), ['bt709', 'smpte170m', 'iec61966-2-1', 'linear'], true)})`;
}

export const VIDEO_METADATA_SHAPE_CHECK = `metadata IS NULL OR COALESCE((${side("(metadata->'original')")} AND (metadata->'playback' = 'null'::jsonb OR ${playback("(metadata->'playback')")})), false)`;
