import { Module, type DynamicModule } from '@nestjs/common';
import { ConfigModule, type ConfigType } from '@nestjs/config';
import { S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { DataSource } from 'typeorm';
import storageConfig from '../config/storage.config';
import { LocalMediaFiles } from '../media/media-files';
import { MediaProcess } from '../media/media-process';
import {
  MediaResourceGuard,
  type MediaCapacityFloor,
} from '../media/media-resource-guard';
import { StorageService } from '../storage/storage.service';
import { WorkerArtifactUpload } from '../storage/worker-artifact-upload';
import { WorkerSourceTransfer } from '../storage/worker-source-transfer';
import { WorkerStorageTransport } from '../storage/worker-storage-transport';
import { ProcessingPersistenceModule } from '../videos/processing-persistence.module';
import { ProcessingFinalizerService } from '../videos/processing-finalizer.service';
import { ProcessingWriterRegistryService } from '../videos/processing-writer-registry.service';
import { FilesystemCapacityService } from './filesystem-capacity.service';
import { MEDIA_PROCESSOR } from './processing-media';
import { Td12ProcessingEnvelope } from './processing-output-envelope';
import {
  RESOURCE_TARGETS,
  type ResourceTarget,
} from './resource-admission.types';
import { WorkerMediaCore } from './worker-media-core';
import {
  WorkerMediaProcessor,
  type WorkerMediaOptions,
} from './worker-media-processor';
import { WorkerMediaWorkspace } from './worker-media-workspace';
import { WorkerStartupOwnership } from './worker-ownership';

const qualification = Symbol('WORKER_MEDIA_SOURCE_ONLY_NOT_QUALIFIED');
const sourceClient = Symbol('WORKER_MEDIA_PRIVATE_SOURCE_CLIENT');

export interface WorkerMediaCompositionOptions extends WorkerMediaOptions {
  readonly targets: readonly ResourceTarget[];
  readonly floors: readonly MediaCapacityFloor[];
  readonly pixelFormats: readonly string[];
}

function requireQualification(): never {
  // Not an environment feature flag or caller-supplied "migration=true".
  // Source intentionally ahead of schema. Only a later reviewed change after
  // actual CLI migration/package/cap/native proofs can replace this refusal.
  throw new Error(
    'Worker media composition is not qualified: migration, TD-12 encode envelope, prlimit pins and native runtime proofs required',
  );
}

/** Real provider graph, SOURCE ONLY. No API/default-worker import, no hooks.
 * Every I/O-acquiring factory depends on the refusing qualification provider.
 * Merely importing this class starts nothing; register refuses synchronously
 * BEFORE WorkerModule can acquire DB/Redis. sourceOnly exposes the graph for
 * source review/future DI tests, NOT an operational bootstrap alternative. */
@Module({})
export class WorkerMediaModule {
  static register(options?: WorkerMediaCompositionOptions): DynamicModule {
    requireQualification();
    // Kept adjacent to the gate so future activation cannot forget the graph.
    return this.sourceOnly(options!);
  }

  private static sourceOnly(
    options: WorkerMediaCompositionOptions,
  ): DynamicModule {
    if (
      !options ||
      !options.targets.length ||
      !options.floors.length ||
      !options.pixelFormats.includes('yuv420p') ||
      options.allocation.multipartPartBytes !== 67108864n ||
      !options.bucket ||
      !options.targets.some((target) => target.name === options.scratch.name) ||
      !options.targets.some((target) => target.name === options.storage.name)
    )
      throw new Error('Explicit worker media configuration required');
    return {
      module: WorkerMediaModule,
      imports: [
        ConfigModule.forFeature(storageConfig),
        ProcessingPersistenceModule,
      ],
      providers: [
        { provide: qualification, useFactory: requireQualification },
        {
          provide: RESOURCE_TARGETS,
          useValue: options.targets.map((target) => ({ ...target })),
        },
        FilesystemCapacityService,
        {
          provide: ProcessingWriterRegistryService,
          inject: [
            qualification,
            DataSource,
            FilesystemCapacityService,
            RESOURCE_TARGETS,
          ],
          useFactory: (
            _qualified: never,
            db: DataSource,
            capacity: FilesystemCapacityService,
            targets: ResourceTarget[],
          ) => new ProcessingWriterRegistryService(db, capacity, targets),
        },
        {
          provide: sourceClient,
          inject: [qualification, storageConfig.KEY, WorkerStartupOwnership],
          useFactory: (
            _qualified: never,
            config: ConfigType<typeof storageConfig>,
            ownership: WorkerStartupOwnership,
          ) => {
            const resource: { client?: S3Client } = {};
            ownership.own(() => {
              resource.client?.destroy();
              return Promise.resolve();
            });
            const client = new S3Client({
              endpoint: config.internalEndpoint,
              region: config.region,
              forcePathStyle: config.forcePathStyle,
              credentials: {
                accessKeyId: config.accessKey,
                secretAccessKey: config.secretKey,
              },
              maxAttempts: 1,
              followRegionRedirects: false,
              requestChecksumCalculation: 'WHEN_REQUIRED',
              responseChecksumValidation: 'WHEN_REQUIRED',
            });
            resource.client = client;
            return client;
          },
        },
        {
          provide: StorageService,
          inject: [sourceClient, storageConfig.KEY],
          // HEAD only. Both unused signing slots share this WORKER-owned client;
          // no StorageModule/API/public client or independent pool is imported.
          useFactory: (
            client: S3Client,
            config: ConfigType<typeof storageConfig>,
          ) => new StorageService(config, client, client, getSignedUrl),
        },
        {
          provide: WorkerStorageTransport,
          inject: [qualification, storageConfig.KEY, WorkerStartupOwnership],
          useFactory: (
            _qualified: never,
            config: ConfigType<typeof storageConfig>,
            ownership: WorkerStartupOwnership,
          ) => {
            const resource: { transport?: WorkerStorageTransport } = {};
            ownership.own(async () => {
              if (resource.transport) await resource.transport.close();
            });
            const transport = new WorkerStorageTransport({
              endpoint: config.internalEndpoint,
              region: config.region,
              credentials: {
                accessKeyId: config.accessKey,
                secretAccessKey: config.secretKey,
              },
              forcePathStyle: config.forcePathStyle,
            });
            resource.transport = transport;
            return transport;
          },
        },
        {
          provide: WorkerSourceTransfer,
          inject: [sourceClient, storageConfig.KEY],
          useFactory: (
            client: S3Client,
            config: ConfigType<typeof storageConfig>,
          ) => new WorkerSourceTransfer(client, config.bucket),
        },
        {
          provide: WorkerArtifactUpload,
          inject: [WorkerStorageTransport, storageConfig.KEY],
          useFactory: (
            transport: WorkerStorageTransport,
            config: ConfigType<typeof storageConfig>,
          ) => new WorkerArtifactUpload(transport, config.bucket),
        },
        { provide: LocalMediaFiles, useFactory: () => new LocalMediaFiles() },
        { provide: MediaProcess, useFactory: () => new MediaProcess() },
        {
          provide: WorkerMediaCore,
          inject: [MediaProcess, LocalMediaFiles],
          useFactory: (process: MediaProcess, files: LocalMediaFiles) =>
            new WorkerMediaCore(process, files, new Set(options.pixelFormats)),
        },
        {
          provide: WorkerMediaWorkspace,
          useFactory: () => new WorkerMediaWorkspace(),
        },
        {
          provide: Td12ProcessingEnvelope,
          useFactory: () => new Td12ProcessingEnvelope(),
        },
        {
          provide: MediaResourceGuard,
          inject: [FilesystemCapacityService],
          useFactory: (capacity: FilesystemCapacityService) =>
            new MediaResourceGuard(capacity, options.floors, (signal) =>
              Promise.resolve(!signal.aborted),
            ),
        },
        {
          provide: WorkerMediaProcessor,
          inject: [
            qualification,
            ProcessingWriterRegistryService,
            StorageService,
            Td12ProcessingEnvelope,
            WorkerMediaWorkspace,
            WorkerSourceTransfer,
            WorkerMediaCore,
            WorkerArtifactUpload,
            WorkerStorageTransport,
            ProcessingFinalizerService,
            MediaResourceGuard,
            WorkerStartupOwnership,
            storageConfig.KEY,
          ],
          useFactory: (
            _qualified: never,
            registry: ProcessingWriterRegistryService,
            head: StorageService,
            envelope: Td12ProcessingEnvelope,
            workspace: WorkerMediaWorkspace,
            source: WorkerSourceTransfer,
            core: WorkerMediaCore,
            upload: WorkerArtifactUpload,
            transport: WorkerStorageTransport,
            finalizer: ProcessingFinalizerService,
            guard: MediaResourceGuard,
            ownership: WorkerStartupOwnership,
            config: ConfigType<typeof storageConfig>,
          ) => {
            if (config.bucket !== options.bucket)
              throw new Error('Worker bucket configuration mismatch');
            const resource: { processor?: WorkerMediaProcessor } = {};
            ownership.own(async () => {
              if (resource.processor) await resource.processor.cancel();
            });
            const processor = new WorkerMediaProcessor({
              registry,
              head,
              envelope,
              workspace,
              source,
              core,
              upload,
              transport,
              finalizer,
              guard,
              options,
            });
            resource.processor = processor;
            return processor;
          },
        },
        { provide: MEDIA_PROCESSOR, useExisting: WorkerMediaProcessor },
      ],
      exports: [MEDIA_PROCESSOR],
    };
  }
}
