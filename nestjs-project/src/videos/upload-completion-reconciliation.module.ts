import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { VideosPersistenceModule } from './videos-persistence.module';
import { UploadCompletionStoreService } from './upload-completion-store.service';
import { UploadCompletionReconcilerService } from './upload-completion-reconciler.service';

// Opt-in for a separately owned context supplying the configured DataSource.
// No VideosModule (HTTP/Auth/admission), broker, hooks or default-worker import.
@Module({
  imports: [VideosPersistenceModule, StorageModule],
  providers: [UploadCompletionStoreService, UploadCompletionReconcilerService],
  exports: [UploadCompletionReconcilerService],
})
export class UploadCompletionReconciliationModule {}
