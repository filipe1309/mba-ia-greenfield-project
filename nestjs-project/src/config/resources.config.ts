import { registerAs } from '@nestjs/config';
import { numberEnv } from './config-env';
import { PHASE03_DEFAULTS as defaults } from './phase03.constants';

export default registerAs('resources', () => ({
  scratchDir: process.env.VIDEO_SCRATCH_DIR ?? '/scratch',
  fixturesDir: process.env.VIDEO_FIXTURES_DIR ?? '/fixtures',
  workerMemoryBytes: numberEnv(
    'VIDEO_WORKER_MEMORY_BYTES',
    defaults.workerMemoryBytes,
  ),
  workerCpu: numberEnv('VIDEO_WORKER_CPU', defaults.workerCpu),
  workerConcurrency: defaults.workerConcurrency,
  workerPids: defaults.workerPids,
  codecThreads: defaults.codecThreads,
  filterThreads: defaults.filterThreads,
  apiMemoryBytes: defaults.apiMemoryBytes,
  apiCpu: defaults.apiCpu,
  redisMemoryBytes: defaults.redisMemoryBytes,
  redisMaxmemoryBytes: defaults.redisMaxmemoryBytes,
  redisCpu: defaults.redisCpu,
  storageMemoryBytes: defaults.storageMemoryBytes,
  storageCpu: defaults.storageCpu,
  hostHeadroomBytes: defaults.hostHeadroomBytes,
  vmHeadroomBytes: defaults.vmHeadroomBytes,
  headroomFraction: defaults.headroomFraction,
  reservationPollMs: defaults.reservationPollMs,
  drainSeconds: defaults.drainSeconds,
  shutdownGraceSeconds: defaults.shutdownGraceSeconds,
  killGraceSeconds: defaults.killGraceSeconds,
}));
