import { Module, type DynamicModule } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ChannelsModule } from '../channels/channels.module';
import { StorageModule } from '../storage/storage.module';
import { ResourceAdmissionModule } from '../processing/resource-admission.module';
import type { ResourceTarget } from '../processing/resource-admission.types';
import { VideosPersistenceModule } from './videos-persistence.module';
import { VideosService } from './videos.service';
import { UploadCreationService } from './upload-creation.service';
import { UploadCreationStoreService } from './upload-creation-store.service';
import { UploadControlStoreService } from './upload-control-store.service';
import { UploadPartsService } from './upload-parts.service';
import { UploadAbortService } from './upload-abort.service';
import { UploadCompletionService } from './upload-completion.service';
import { UploadCompletionStoreService } from './upload-completion-store.service';
import { VideosController } from './videos.controller';
import { VideoReadController } from './video-read.controller';
import { VideoReadService } from './video-read.service';
import { uploadCapacityTargets } from './upload-capacity.factory';
import {
  UPLOAD_CREATION_OPTIONS,
  VIDEO_ID_FACTORY,
  type UploadCreationOptions,
} from './videos.constants';
@Module({})
export class VideosModule {
  static runtime(): DynamicModule {
    return this.configured(
      ResourceAdmissionModule.registerFactory(uploadCapacityTargets),
      { storageTarget: 'storage' },
    );
  }
  // Local MinIO capacity is measured through an explicitly preflighted bind of
  // its actual data filesystem. Remote S3 without a trusted capacity provider is
  // unsupported/fail-closed, never measured from the API overlay or auto-mounted.
  static register(
    targets: ResourceTarget[],
    options: UploadCreationOptions,
  ): DynamicModule {
    if (!targets.some((target) => target.name === options.storageTarget))
      throw new Error('Explicit MinIO capacity target required');
    return this.configured(ResourceAdmissionModule.register(targets), options);
  }

  private static configured(
    admission: DynamicModule,
    options: UploadCreationOptions,
  ): DynamicModule {
    return {
      module: VideosModule,
      imports: [
        VideosPersistenceModule,
        ChannelsModule,
        StorageModule,
        admission,
      ],
      controllers: [VideosController, VideoReadController],
      providers: [
        VideosService,
        VideoReadService,
        UploadCreationService,
        UploadCreationStoreService,
        UploadControlStoreService,
        UploadPartsService,
        UploadAbortService,
        UploadCompletionService,
        UploadCompletionStoreService,
        { provide: UPLOAD_CREATION_OPTIONS, useValue: options },
        { provide: VIDEO_ID_FACTORY, useValue: randomUUID },
      ],
      exports: [VideosService, UploadCreationService],
    };
  }
}
