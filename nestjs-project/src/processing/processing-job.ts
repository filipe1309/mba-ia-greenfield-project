import type { JobsOptions } from 'bullmq';
import { PHASE03_DEFAULTS as defaults } from '../config/phase03.constants';
import type { ProcessingPayload } from '../videos/entities/processing-outbox.entity';

export const PROCESSING_QUEUE = 'video-processing';
export const PROCESSING_JOB = 'processing-requested';
export class InvalidProcessingJobError extends Error {
  constructor() {
    super('Invalid processing job');
  }
}
export class ProcessingTransportError extends Error {
  constructor() {
    super('Processing transport unavailable');
  }
}
export class ProcessingFenceError extends Error {
  constructor() {
    super('Processing ownership lost');
  }
}

export function isProcessingTransportFailure(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = 'code' in error ? error.code : undefined;
  return (
    [
      'ECONNREFUSED',
      'ECONNRESET',
      'ETIMEDOUT',
      'EPIPE',
      'ENOTFOUND',
      'EAI_AGAIN',
    ].includes(String(code)) ||
    /^(Connection is closed\.|Stream isn't writeable|Reached the max retries per request limit|Command timed out|Connection timeout|connect E|READONLY |LOADING |CLUSTERDOWN |MASTERDOWN |OOM command not allowed)/.test(
      error.message,
    )
  );
}

export function parseProcessingJob(input: unknown): ProcessingPayload {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new InvalidProcessingJobError();
  const value = input as Record<string, unknown>;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  if (
    Object.keys(value).sort().join(',') !==
      'generation,originalKey,outboxId,version,videoId' ||
    value.version !== 1 ||
    typeof value.videoId !== 'string' ||
    !uuid.test(value.videoId) ||
    typeof value.outboxId !== 'string' ||
    !uuid.test(value.outboxId) ||
    typeof value.generation !== 'number' ||
    !Number.isSafeInteger(value.generation) ||
    value.generation < 1 ||
    value.generation > 2147483647 ||
    typeof value.originalKey !== 'string' ||
    value.originalKey.length < 1 ||
    Buffer.byteLength(value.originalKey) > 1024 ||
    !/^[a-zA-Z0-9/_-]+(?:\.[a-zA-Z0-9_-]+)*$/.test(value.originalKey) ||
    value.originalKey.startsWith('/') ||
    value.originalKey.split('/').some((part) => !part || part === '..')
  ) {
    throw new InvalidProcessingJobError();
  }
  return {
    version: 1,
    outboxId: value.outboxId,
    videoId: value.videoId,
    generation: value.generation,
    originalKey: value.originalKey,
  };
}

export function processingJobId(payload: ProcessingPayload): string {
  return `video-${payload.videoId}-g${payload.generation}`;
}

export function processingJobOptions(payload: ProcessingPayload): JobsOptions {
  return {
    jobId: processingJobId(payload),
    attempts: defaults.executionAttempts,
    backoff: {
      type: 'exponential',
      delay: defaults.retryDelayMs,
      jitter: defaults.retryJitter,
    },
    removeOnComplete: { age: 86400, count: 1000 },
    removeOnFail: { age: 604800, count: 10000 },
  };
}
