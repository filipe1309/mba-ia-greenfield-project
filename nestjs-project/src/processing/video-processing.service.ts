import { Inject, Injectable, Optional } from '@nestjs/common';
import { ProcessingExecutionStoreService } from '../videos/processing-execution-store.service';
import {
  InvalidProcessingJobError,
  parseProcessingJob,
} from './processing-job';
import {
  MEDIA_PROCESSOR,
  MediaProcessingFailure,
  ProcessingAttemptFailure,
  type MediaProcessor,
} from './processing-media';
import { withLeaseHeartbeat } from './lease-heartbeat';
import { PHASE03_DEFAULTS as defaults } from '../config/phase03.constants';

@Injectable()
export class VideoProcessingService {
  constructor(
    private readonly store: ProcessingExecutionStoreService,
    @Optional()
    @Inject(MEDIA_PROCESSOR)
    private readonly media?: MediaProcessor,
  ) {}

  async process(input: unknown): Promise<void> {
    const payload = parseProcessingJob(input);
    if (!this.media)
      throw new Error('SI15 media processor and admission provider required');
    try {
      const state = await this.store.preflight(payload);
      if (state === 'invalid') throw new InvalidProcessingJobError();
      if (state === 'terminal' || state === 'exhausted') return;
      if (state !== 'runnable') throw new Error('Processing claim unavailable');
      const permit = await this.media.admit(payload);
      if (!permit) throw new Error('Processing admission unavailable');
      try {
        const claim = await this.store.claim(payload);
        if (!claim) throw new Error('Processing claim unavailable');
        try {
          await withLeaseHeartbeat(
            async () => {
              await this.store.heartbeat(claim);
            },
            async (signal) => {
              await this.media!.execute(claim, permit, signal);
            },
          );
        } catch (error) {
          if (error instanceof MediaProcessingFailure) {
            // Renewal is joined before transitioning. Media must establish
            // child/request close before reporting a classified failure.
            await this.store.fail(claim, error.code, error.permanent);
            throw new ProcessingAttemptFailure(
              error.permanent || claim.attempt >= defaults.executionAttempts,
            );
          }
          throw error;
        }
        await this.store.assertAcknowledged(claim);
      } finally {
        await permit.close();
      }
    } catch (error) {
      if (error instanceof InvalidProcessingJobError) throw error;
      if (error instanceof ProcessingAttemptFailure) throw error;
      if (
        error instanceof Error &&
        [
          'Processing admission unavailable',
          'Processing claim unavailable',
        ].includes(error.message)
      )
        throw error;
      // Transport sees only fixed strings, never SDK URLs/paths/stacks/secrets.
      throw new Error('Processing execution failed');
    }
  }
}
