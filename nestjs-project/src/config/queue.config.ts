import { registerAs } from '@nestjs/config';
import { numberEnv, requiredEnv } from './config-env';
import { PHASE03_DEFAULTS as defaults } from './phase03.constants';

export default registerAs('queue', () => ({
  redis: {
    host: requiredEnv('QUEUE_REDIS_HOST'),
    port: numberEnv('QUEUE_REDIS_PORT', defaults.redisPort),
  },
  executionAttempts: defaults.executionAttempts,
  retryDelayMs: defaults.retryDelayMs,
  retryJitter: defaults.retryJitter,
  leaseSeconds: defaults.leaseSeconds,
  heartbeatSeconds: defaults.heartbeatSeconds,
  reconcileSeconds: defaults.reconcileSeconds,
  outboxRetentionSeconds: defaults.outboxRetentionSeconds,
  loserRetentionSeconds: defaults.loserRetentionSeconds,
  completedRetention: { age: 86_400, count: 1_000 },
  failedRetention: { age: 604_800, count: 10_000 },
}));
