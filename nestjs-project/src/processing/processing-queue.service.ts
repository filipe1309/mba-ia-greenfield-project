import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { Queue } from 'bullmq';
import queueConfig from '../config/queue.config';
import type { ProcessingPayload } from '../videos/entities/processing-outbox.entity';
import {
  parseProcessingJob,
  PROCESSING_JOB,
  PROCESSING_QUEUE,
  processingJobId,
  processingJobOptions,
  ProcessingTransportError,
  isProcessingTransportFailure,
} from './processing-job';

@Injectable()
export class ProcessingQueueService {
  private queue?: Queue;
  private ownsQueue = false;
  private readonly logger = new Logger(ProcessingQueueService.name);
  constructor(
    @Inject(queueConfig.KEY)
    private readonly config: ConfigType<typeof queueConfig>,
  ) {}

  start(): void {
    this.attach(
      new Queue(PROCESSING_QUEUE, {
        connection: {
          ...this.config.redis,
          maxRetriesPerRequest: 1,
          enableOfflineQueue: false,
          connectTimeout: 2000,
          commandTimeout: 3000,
        },
      }),
    );
    this.ownsQueue = true;
  }

  attach(queue: Queue): void {
    if (this.queue) throw new Error('Processing producer already started');
    this.queue = queue;
    // Never log raw Redis errors/URLs or put them in Bull failedReason.
    queue.on('error', () => {
      this.logger.warn('Processing producer connection unavailable');
    });
  }

  async ensure(input: ProcessingPayload): Promise<void> {
    const payload = parseProcessingJob(input);
    if (!this.queue) this.start();
    const queue = this.queue!;
    try {
      // Each retry race restarts from getJob, never from a stale Job object.
      // Three inspections bound contention; the durable relay repairs later.
      for (let inspection = 0; inspection < 3; inspection++) {
        const job = await queue.getJob(processingJobId(payload));
        if (!job) {
          await queue.add(
            PROCESSING_JOB,
            payload,
            processingJobOptions(payload),
          );
          continue; // add dedup may have lost to a foreign concurrent publisher.
        }
        const existing = parseProcessingJob(job.data);
        if (
          existing.outboxId !== payload.outboxId ||
          existing.videoId !== payload.videoId ||
          existing.generation !== payload.generation ||
          existing.originalKey !== payload.originalKey
        ) {
          throw new Error('Processing job identity conflict');
        }
        const state = await job.getState();
        // A terminal broker job is NOT proof of a terminal DB result. Retry
        // without deleting history; SQL budget/backoff/fence remain authoritative.
        if (state === 'failed' || state === 'completed') {
          try {
            await job.retry(state);
            return;
          } catch (error) {
            // Exact installed BullMQ6 finishedErrors codes, only at retry:
            // missing key, missing lock, changed expected set. Other script
            // errors (dependencies/corruption/API mismatch) remain fatal.
            if (
              !(error instanceof Error) ||
              !('code' in error) ||
              ![-1, -2, -3].includes(error.code as number)
            )
              throw error;
            continue;
          }
        }
        if (
          [
            'waiting',
            'active',
            'delayed',
            'prioritized',
            'waiting-children',
          ].includes(state)
        )
          return;
        if (state !== 'unknown')
          throw new Error('Unsupported processing broker state');
      }
      throw new ProcessingTransportError();
    } catch (error) {
      if (error instanceof ProcessingTransportError) throw error;
      if (
        error instanceof Error &&
        (error.message === 'Invalid processing job' ||
          error.message === 'Processing job identity conflict')
      )
        throw error;
      if (!isProcessingTransportFailure(error))
        throw new Error('Processing producer fatal failure');
      // BullMQ's initial connection promise may remain rejected after an
      // offline startup. A later finite cycle creates a fresh owned producer.
      if (this.ownsQueue) {
        this.queue = undefined;
        await queue.disconnect();
      }
      throw new ProcessingTransportError();
    }
  }

  async close(): Promise<void> {
    if (!this.queue) return;
    // disconnect is used instead of an unbounded reconnect/QUIT wait. The
    // producer owns its connection; no shared API/worker connection is closed.
    await this.queue.disconnect();
  }
}
