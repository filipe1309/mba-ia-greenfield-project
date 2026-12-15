import { Module, type DynamicModule, type Type } from '@nestjs/common';
import { ConfigModule, type ConfigType } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import databaseConfig from '../config/database.config';
import queueConfig from '../config/queue.config';
import { PERSISTENCE_ENTITIES } from '../database/persistence-entities';
import { ProcessingPersistenceModule } from '../videos/processing-persistence.module';
import { OutboxDispatcherService } from './outbox-dispatcher.service';
import { ProcessingQueueService } from './processing-queue.service';
import { VideoProcessingService } from './video-processing.service';
import { WorkerRuntimeService } from './worker-runtime.service';
import { WorkerLifecycleService } from './worker-lifecycle.service';
import {
  WorkerOwnershipModule,
  WorkerStartupOwnership,
} from './worker-ownership';

@Module({})
export class WorkerModule {
  // Entrypoint supplies LeanMediaModule exporting the production processor.
  // Explicit helper calls still reject a missing media composition.
  static register(
    mediaModule?: Type<unknown>,
    ownership = new WorkerStartupOwnership(),
  ): DynamicModule {
    if (!mediaModule)
      throw new Error('SI15 media processor and admission provider required');
    return {
      module: WorkerModule,
      imports: [
        WorkerOwnershipModule.register(ownership),
        ConfigModule.forRoot({
          isGlobal: true,
          load: [databaseConfig, queueConfig],
        }),
        TypeOrmModule.forRootAsync({
          inject: [databaseConfig.KEY],
          useFactory: (config: ConfigType<typeof databaseConfig>) => {
            if (!process.env.DB_HOST || !process.env.DB_NAME)
              throw new Error(
                'Explicit worker database configuration required',
              );
            return {
              type: 'postgres' as const,
              host: config.host,
              port: config.port,
              username: config.username,
              password: config.password,
              database: config.name,
              entities: PERSISTENCE_ENTITIES,
              synchronize: false,
              migrationsRun: false,
              retryAttempts: 1,
              extra: {
                statement_timeout: 5000,
                lock_timeout: 2000,
                connectionTimeoutMillis: 5000,
              },
            };
          },
          dataSourceFactory: async (options) => {
            if (!options)
              throw new Error(
                'Explicit worker database configuration required',
              );
            const db = new DataSource(options);
            const resource: { initializing?: Promise<DataSource> } = {};
            ownership.own(async () => {
              // Initialization may settle after Nest has already rejected.
              if (resource.initializing)
                await Promise.allSettled([resource.initializing]);
              if (db.isInitialized) await db.destroy();
            });
            const initializing = db.initialize();
            resource.initializing = initializing;
            return await initializing;
          },
        }),
        ProcessingPersistenceModule,
        mediaModule,
      ],
      providers: [
        ProcessingQueueService,
        OutboxDispatcherService,
        VideoProcessingService,
        WorkerLifecycleService,
        WorkerRuntimeService,
      ],
    };
  }
}
