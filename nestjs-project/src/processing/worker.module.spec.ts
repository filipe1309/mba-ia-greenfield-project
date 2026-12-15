import { Test } from '@nestjs/testing';
import { WorkerRuntimeService } from './worker-runtime.service';
import { OutboxDispatcherService } from './outbox-dispatcher.service';
import { ProcessingQueueService } from './processing-queue.service';
import { VideoProcessingService } from './video-processing.service';
import queueConfig from '../config/queue.config';
import { WorkerLifecycleService } from './worker-lifecycle.service';
import { WorkerModule } from './worker.module';
import { DataSource } from 'typeorm';
import { Module } from '@nestjs/common';

@Module({})
class TestMediaModule {}

describe('worker fail-closed composition (offline authored)', () => {
  it('should compile the actual worker graph with overridden DB and no HTTP/auth/swagger dependencies', async () => {
    const previous = process.env.QUEUE_REDIS_HOST;
    process.env.QUEUE_REDIS_HOST = 'redis';
    try {
      const module = await Test.createTestingModule({
        imports: [WorkerModule.register(TestMediaModule)],
      })
        .overrideProvider(DataSource)
        .useValue({
          entityMetadatas: [],
          options: { type: 'postgres' },
          getRepository: jest.fn(),
          isInitialized: false,
        })
        .compile();
      try {
        expect(module.get(WorkerRuntimeService)).toBeDefined();
        expect(() =>
          module.get<unknown>('AuthService', { strict: false }),
        ).toThrow();
      } finally {
        await module.close();
      }
    } finally {
      if (previous === undefined) delete process.env.QUEUE_REDIS_HOST;
      else process.env.QUEUE_REDIS_HOST = previous;
    }
  });
  it('should refuse startup before creating a consumer or polling when no real media provider exists', async () => {
    const dispatcher = { cycle: jest.fn() };
    const queue = { start: jest.fn(), close: jest.fn() };
    const module = await Test.createTestingModule({
      providers: [
        WorkerRuntimeService,
        WorkerLifecycleService,
        { provide: OutboxDispatcherService, useValue: dispatcher },
        { provide: ProcessingQueueService, useValue: queue },
        { provide: VideoProcessingService, useValue: {} },
        {
          provide: queueConfig.KEY,
          useValue: { redis: { host: 'redis', port: 6379 } },
        },
      ],
    }).compile();
    try {
      await expect(module.init()).rejects.toThrow(
        'SI15 media processor and admission provider required',
      );
      expect(queue.start).not.toHaveBeenCalled();
      expect(dispatcher.cycle).not.toHaveBeenCalled();
    } finally {
      await expect(module.close()).rejects.toThrow(
        'SI15 media processor and admission provider required',
      );
    }
  });
});
