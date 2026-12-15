import { Injectable } from '@nestjs/common';
import { ProcessingOutboxStoreService } from '../videos/processing-outbox-store.service';
import { ProcessingQueueService } from './processing-queue.service';
import { withLeaseHeartbeat } from './lease-heartbeat';
import { ProcessingTransportError } from './processing-job';

@Injectable()
export class OutboxDispatcherService {
  private running = false;
  constructor(
    private readonly store: ProcessingOutboxStoreService,
    private readonly queue: ProcessingQueueService,
  ) {}

  async cycle(signal?: AbortSignal): Promise<void> {
    if (this.running) throw new Error('Dispatcher cycle already running');
    this.running = true;
    try {
      for (let count = 0; count < 10 && !signal?.aborted; count++) {
        const claim = await this.store.claim();
        if (!claim) return;
        try {
          await withLeaseHeartbeat(
            async () => {
              await this.store.heartbeat(claim);
            },
            async () => {
              await this.queue.ensure(claim.payload);
            },
          );
        } catch (error) {
          if (error instanceof ProcessingTransportError) {
            await this.store.defer(claim);
            throw error;
          }
          // DB, invalid intent and lost ownership are fatal, not broker retries.
          throw error;
        }
        await this.store.dispatched(claim);
      }
    } finally {
      this.running = false;
    }
  }
}
