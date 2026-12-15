import { Module } from '@nestjs/common';
import { VideosPersistenceModule } from './videos-persistence.module';
import { ProcessingOutboxStoreService } from './processing-outbox-store.service';
import { ProcessingExecutionStoreService } from './processing-execution-store.service';
import { ProcessingFinalizerService } from './processing-finalizer.service';

@Module({
  imports: [VideosPersistenceModule],
  providers: [
    ProcessingOutboxStoreService,
    ProcessingExecutionStoreService,
    ProcessingFinalizerService,
  ],
  exports: [
    ProcessingOutboxStoreService,
    ProcessingExecutionStoreService,
    ProcessingFinalizerService,
  ],
})
export class ProcessingPersistenceModule {}
