import { Module, type DynamicModule } from '@nestjs/common';
import { ResourceAdmissionService } from './resource-admission.service';
import { FilesystemCapacityService } from './filesystem-capacity.service';
import {
  RESOURCE_TARGETS,
  type ResourceTarget,
} from './resource-admission.types';
import { VideosPersistenceModule } from '../videos/videos-persistence.module';

@Module({})
export class ResourceAdmissionModule {
  static registerFactory(
    factory: () => Promise<ResourceTarget[]>,
  ): DynamicModule {
    const result = this.register([]);
    result.providers = [
      ResourceAdmissionService,
      FilesystemCapacityService,
      { provide: RESOURCE_TARGETS, useFactory: factory },
    ];
    return result;
  }

  static register(targets: ResourceTarget[]): DynamicModule {
    return {
      module: ResourceAdmissionModule,
      imports: [VideosPersistenceModule],
      providers: [
        ResourceAdmissionService,
        FilesystemCapacityService,
        { provide: RESOURCE_TARGETS, useValue: targets },
      ],
      exports: [ResourceAdmissionService],
    };
  }
}
