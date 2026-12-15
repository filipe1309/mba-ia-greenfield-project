import { Test, type TestingModule } from '@nestjs/testing';
import { Queue } from 'bullmq';
import { randomUUID } from 'node:crypto';
import queueConfig from '../config/queue.config';
import { ProcessingQueueService } from './processing-queue.service';
import { PROCESSING_QUEUE, processingJobId } from './processing-job';

// Real Redis harness, source only. Never FLUSHDB/obliterate shared queues.
describe('ProcessingQueueService (real isolated Redis namespace)', () => {
  let module: TestingModule;
  let queue: Queue;
  let service: ProcessingQueueService;
  const payload = {
    version: 1 as const,
    outboxId: randomUUID(),
    videoId: randomUUID(),
    generation: 1,
    originalKey: 'original/object',
  };
  beforeAll(async () => {
    if (process.env.NODE_ENV !== 'test' || !process.env.QUEUE_REDIS_HOST)
      throw new Error('Explicit test Redis required');
    queue = new Queue(PROCESSING_QUEUE, {
      prefix: `si14-test-${randomUUID()}`,
      connection: {
        host: process.env.QUEUE_REDIS_HOST,
        port: Number(process.env.QUEUE_REDIS_PORT ?? 6379),
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        connectTimeout: 2000,
        commandTimeout: 3000,
      },
    });
    await queue.waitUntilReady();
    module = await Test.createTestingModule({
      providers: [
        ProcessingQueueService,
        { provide: queueConfig.KEY, useValue: queueConfig() },
      ],
    }).compile();
    // Explicit injection seam: no production connection is created by the service.
    service = module.get(ProcessingQueueService);
    service.attach(queue);
  });
  afterAll(async () => {
    try {
      const job = await queue?.getJob(processingJobId(payload));
      if (job) await job.remove();
    } finally {
      await service?.close();
      await module?.close();
    }
  });
  it('should deduplicate and rebuild a lost broker job without modifying the durable intent', async () => {
    await service.ensure(payload);
    await service.ensure(payload);
    expect(await queue.getWaitingCount()).toBe(1);
    const first = await queue.getJob(processingJobId(payload));
    expect(first?.data).toEqual(payload);
    // Simulates loss of this owned job only, never global Redis data loss.
    await first!.remove();
    await service.ensure(payload);
    expect((await queue.getJob(processingJobId(payload)))?.data).toEqual(
      payload,
    );
  });
  it('should publish with its own startup connection before any command is sent', async () => {
    const startupModule = await Test.createTestingModule({
      providers: [
        ProcessingQueueService,
        { provide: queueConfig.KEY, useValue: queueConfig() },
      ],
    }).compile();
    const producer = startupModule.get(ProcessingQueueService);
    const observer = new Queue(PROCESSING_QUEUE, {
      connection: { ...queueConfig().redis, maxRetriesPerRequest: 1 },
    });
    const ownedPayload = {
      ...payload,
      videoId: randomUUID(),
      outboxId: randomUUID(),
    };
    try {
      producer.start();
      await producer.ensure(ownedPayload);
      const job = await observer.getJob(processingJobId(ownedPayload));
      expect(job?.data).toEqual(ownedPayload);
    } finally {
      try {
        await producer.close();
      } finally {
        try {
          const job = await observer.getJob(processingJobId(ownedPayload));
          if (job) await job.remove();
        } finally {
          await observer.close();
          await startupModule.close();
        }
      }
    }
  });
});
