import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import storageConfig from '../config/storage.config';
import { LocalMediaFiles } from '../media/media-files';
import { MediaProcess } from '../media/media-process';
import { StorageModule } from '../storage/storage.module';
import { LeanProcessingFinalizerService } from '../videos/lean-processing-finalizer.service';
import { LeanMediaIo } from './lean-media-io';
import { LeanMediaProcessor } from './lean-media-processor';
import { LeanMediaTools } from './lean-media-tools';
import { MEDIA_PROCESSOR } from './processing-media';

@Module({
  imports: [ConfigModule.forFeature(storageConfig), StorageModule],
  providers: [
    LeanMediaIo,
    LeanMediaTools,
    LeanMediaProcessor,
    LeanProcessingFinalizerService,
    { provide: LocalMediaFiles, useFactory: () => new LocalMediaFiles() },
    { provide: MediaProcess, useFactory: () => new MediaProcess() },
    { provide: MEDIA_PROCESSOR, useExisting: LeanMediaProcessor },
  ],
  exports: [MEDIA_PROCESSOR],
})
export class LeanMediaModule {}
