import {
  Inject,
  Injectable,
  Logger,
  Optional,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { Worker, UnrecoverableError } from 'bullmq';
import queueConfig from '../config/queue.config';
import { PHASE03_DEFAULTS as defaults } from '../config/phase03.constants';
import { OutboxDispatcherService } from './outbox-dispatcher.service';
import { ProcessingQueueService } from './processing-queue.service';
import { VideoProcessingService } from './video-processing.service';
import {
  PROCESSING_JOB,
  PROCESSING_QUEUE,
  InvalidProcessingJobError,
  ProcessingTransportError,
  isProcessingTransportFailure,
} from './processing-job';
import {
  MEDIA_PROCESSOR,
  ProcessingAttemptFailure,
  type MediaProcessor,
} from './processing-media';
import { WorkerLifecycleService } from './worker-lifecycle.service';
import { WorkerStartupOwnership } from './worker-ownership';

@Injectable()
export class WorkerRuntimeService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(WorkerRuntimeService.name);
  private readonly stopController = new AbortController();
  private worker?: Worker;
  private loop?: Promise<void>;
  private consuming?: Promise<void>;
  private failure?: Error;
  private wake?: () => void;
  private wakeConsumer?: () => void;
  private shutdown?: Promise<void>;
  constructor(
    private readonly dispatcher: OutboxDispatcherService,
    private readonly queue: ProcessingQueueService,
    private readonly processing: VideoProcessingService,
    private readonly lifecycle: WorkerLifecycleService,
    @Inject(queueConfig.KEY)
    private readonly config: ConfigType<typeof queueConfig>,
    @Optional()
    @Inject(MEDIA_PROCESSOR)
    private readonly media?: MediaProcessor,
    @Optional() private readonly ownership?: WorkerStartupOwnership,
  ) {}

  onApplicationBootstrap(): void {
    // Must happen BEFORE any Redis producer, consumer, poll or execution claim.
    if (!this.media)
      throw new Error('SI15 media processor and admission provider required');
    this.ownership?.own(async () => {
      await this.onModuleDestroy();
    });
    this.queue.start();
    this.worker = new Worker(
      PROCESSING_QUEUE,
      async (job) => {
        if (job.name !== PROCESSING_JOB)
          throw new UnrecoverableError('Invalid processing job');
        try {
          await this.processing.process(job.data);
        } catch (error) {
          if (error instanceof InvalidProcessingJobError)
            throw new UnrecoverableError('Invalid processing job');
          if (error instanceof ProcessingAttemptFailure) {
            if (error.permanent)
              throw new UnrecoverableError('Processing permanently failed');
            throw new Error('Processing retry scheduled');
          }
          if (
            error instanceof Error &&
            [
              'Processing admission unavailable',
              'Processing claim unavailable',
            ].includes(error.message)
          )
            throw error;
          // Unknown/DB/media implementation errors stop this runtime. They are
          // never transformed into fake success or logged with untrusted details.
          this.fatal();
          throw new UnrecoverableError('Processing execution failed');
        }
      },
      {
        connection: { ...this.config.redis, maxRetriesPerRequest: null },
        autorun: false,
        concurrency: defaults.workerConcurrency,
        lockDuration: defaults.leaseSeconds * 1000,
        lockRenewTime: defaults.heartbeatSeconds * 1000,
      },
    );
    this.worker.on('error', (error) => {
      if (isProcessingTransportFailure(error)) {
        this.logger.warn(
          'Processing consumer transport unavailable; reconnect pending',
        );
        return; // Bull owns reconnect; retain poll/repair and durable intent.
      }
      this.fatal();
    });
    this.consuming = this.consume();
    this.loop = this.poll();
  }

  private fatal(): void {
    this.failure = new Error('Worker fatal failure');
    this.logger.error('Worker fatal failure; durable intent retained');
    this.stopController.abort();
    this.wake?.();
    this.wakeConsumer?.();
  }

  private async consume(): Promise<void> {
    while (!this.stopController.signal.aborted) {
      try {
        await this.worker!.run();
        return;
      } catch (error) {
        if (this.stopController.signal.aborted) return;
        if (!isProcessingTransportFailure(error)) {
          this.fatal();
          return;
        }
        this.logger.warn(
          'Processing consumer transport unavailable; bounded restart pending',
        );
      }
      // run() has settled (Bull resets running in finally). Never overlap runs.
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, defaults.reconcileSeconds * 1000);
        this.wakeConsumer = () => {
          clearTimeout(timer);
          resolve();
        };
      });
    }
  }

  private async poll(): Promise<void> {
    while (!this.stopController.signal.aborted) {
      try {
        await this.dispatcher.cycle(this.stopController.signal);
      } catch (error) {
        if (!(error instanceof ProcessingTransportError)) {
          this.fatal();
          break;
        }
        this.logger.warn(
          'Processing transport unavailable; durable retry scheduled',
        );
      }
      if (this.stopController.signal.aborted) break;
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, defaults.reconcileSeconds * 1000);
        this.wake = () => {
          clearTimeout(timer);
          resolve();
        };
      });
    }
  }

  async wait(): Promise<void> {
    await this.loop;
    if (this.failure) throw this.failure;
  }

  requestStop(): void {
    this.stopController.abort();
    this.wake?.();
    this.wakeConsumer?.();
  }

  async onModuleDestroy(): Promise<void> {
    this.shutdown ??= this.close();
    await this.shutdown;
  }

  private async close(): Promise<void> {
    this.requestStop();
    if (!this.worker) {
      await this.queue.close();
      return;
    }
    await this.lifecycle.shutdown(
      async () => {
        // BullMQ6 caches the first close promise: close(true) cannot escalate a
        // previously blocked close(). Pause intake instead; keep renewal alive.
        await this.worker!.pause();
        await this.loop;
      },
      async () => {
        await this.media!.cancel();
      },
      async () => {
        await this.worker!.close(true);
        await this.consuming;
        await this.queue.close();
      },
    );
  }
}
