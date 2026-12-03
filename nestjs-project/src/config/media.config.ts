import { registerAs } from '@nestjs/config';
import { numberEnv } from './config-env';
import { PHASE03_DEFAULTS as defaults } from './phase03.constants';

export default registerAs('media', () => ({
  maxUploadBytes: numberEnv('VIDEO_MAX_UPLOAD_BYTES', defaults.maxUploadBytes),
  partSizeBytes: numberEnv('VIDEO_PART_SIZE_BYTES', defaults.partSizeBytes),
  sessionTtlSeconds: numberEnv(
    'VIDEO_SESSION_TTL_SECONDS',
    defaults.sessionTtlSeconds,
  ),
  putUrlTtlSeconds: defaults.putUrlTtlSeconds,
  resolverTtlSeconds: defaults.resolverTtlSeconds,
  urlBatchSize: defaults.urlBatchSize,
  clientPutConcurrency: defaults.clientPutConcurrency,
  probeTimeoutSeconds: defaults.probeTimeoutSeconds,
  probeRetryTimeoutSeconds: defaults.probeRetryTimeoutSeconds,
  probeStdoutBytes: defaults.probeStdoutBytes,
  stderrBytes: defaults.stderrBytes,
  thumbnail: {
    width: defaults.thumbnailWidth,
    height: defaults.thumbnailHeight,
    quality: defaults.thumbnailQuality,
    timeoutSeconds: defaults.thumbnailTimeoutSeconds,
    maxBytes: defaults.thumbnailMaxBytes,
  },
  encode: {
    crf: defaults.encodeCrf,
    preset: defaults.encodePreset,
    audioBitRate: defaults.audioBitRate,
  },
  watchdogSeconds: defaults.watchdogSeconds,
  minimumDeadlineSeconds: defaults.minimumDeadlineSeconds,
  durationDeadlineFactor: defaults.durationDeadlineFactor,
}));
