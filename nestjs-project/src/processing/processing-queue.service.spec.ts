import { Test, type TestingModule } from '@nestjs/testing';
import type { Queue } from 'bullmq';
import { randomUUID } from 'node:crypto';
import queueConfig from '../config/queue.config';
import { ProcessingQueueService } from './processing-queue.service';

describe('ProcessingQueueService transport boundary (offline authored)', () => {
  let module: TestingModule;
  let service: ProcessingQueueService;
  const payload = {
    version: 1 as const,
    videoId: randomUUID(),
    outboxId: randomUUID(),
    generation: 1,
    originalKey: 'original/object',
  };
  const job = { data: payload, getState: jest.fn(), retry: jest.fn() };
  const queue = {
    on: jest.fn(),
    getJob: jest.fn(),
    add: jest.fn(),
    disconnect: jest.fn(),
  };
  beforeEach(async () => {
    jest.resetAllMocks();
    job.retry.mockResolvedValue(undefined);
    queue.getJob.mockResolvedValue(job);
    job.getState.mockResolvedValue('waiting');
    module = await Test.createTestingModule({
      providers: [
        ProcessingQueueService,
        {
          provide: queueConfig.KEY,
          useValue: { redis: { host: 'redis', port: 6379 } },
        },
      ],
    }).compile();
    service = module.get(ProcessingQueueService);
    service.attach(queue as unknown as Queue);
  });
  afterEach(async () => {
    await module.close();
  });
  it('should retain an existing waiting job without removing it or publishing another', async () => {
    await service.ensure(payload);
    expect(queue.add).not.toHaveBeenCalled();
    expect(job.retry).not.toHaveBeenCalled();
  });
  it.each(['failed', 'completed'])(
    'should repair a broker %s state through retry without resetting DB budget',
    async (state) => {
      job.getState.mockResolvedValueOnce(state);
      await service.ensure(payload);
      expect(job.retry).toHaveBeenCalledWith(state);
      expect(queue.add).not.toHaveBeenCalled();
    },
  );
  it('should sanitize broker errors but propagate unknown API failures as fatal', async () => {
    queue.getJob.mockRejectedValueOnce(
      Object.assign(new Error('redis://secret'), { code: 'ECONNREFUSED' }),
    );
    await expect(service.ensure(payload)).rejects.toThrow(
      'Processing transport unavailable',
    );
    queue.getJob.mockRejectedValueOnce(new TypeError('secret internal API'));
    await expect(service.ensure(payload)).rejects.toThrow(
      'Processing producer fatal failure',
    );
  });
  it('should reject a foreign outbox under the same logical jobId without retrying it', async () => {
    queue.getJob.mockResolvedValueOnce({
      ...job,
      data: { ...payload, outboxId: randomUUID() },
    });
    await expect(service.ensure(payload)).rejects.toThrow(
      'Processing job identity conflict',
    );
    expect(job.retry).not.toHaveBeenCalled();
  });
  it.each(['waiting', 'active', 'delayed'])(
    'should reinspect identity after a retry race won by another relay (%s)',
    async (state) => {
      job.getState.mockResolvedValueOnce('failed').mockResolvedValue(state);
      job.retry.mockRejectedValueOnce(
        Object.assign(new Error('retry state changed'), { code: -3 }),
      );
      await expect(service.ensure(payload)).resolves.toBeUndefined();
      expect(queue.getJob).toHaveBeenCalledTimes(2);
      expect(job.retry).toHaveBeenCalledTimes(1);
      expect(queue.add).not.toHaveBeenCalled();
    },
  );
  it('should recreate a job removed between inspection and retry, then verify the published identity', async () => {
    job.getState
      .mockResolvedValueOnce('completed')
      .mockResolvedValue('waiting');
    job.retry.mockRejectedValueOnce(
      Object.assign(new Error('missing job'), { code: -1 }),
    );
    queue.getJob
      .mockResolvedValueOnce(job)
      .mockResolvedValueOnce(undefined)
      .mockResolvedValue(job);
    await service.ensure(payload);
    expect(queue.add).toHaveBeenCalledTimes(1);
    expect(queue.getJob).toHaveBeenCalledTimes(3);
  });
  it('should reject a replacement foreign intent discovered after a retry race', async () => {
    job.getState.mockResolvedValueOnce('failed');
    job.retry.mockRejectedValueOnce(
      Object.assign(new Error('locked'), { code: -2 }),
    );
    queue.getJob.mockResolvedValueOnce(job).mockResolvedValueOnce({
      ...job,
      data: { ...payload, outboxId: randomUUID() },
    });
    await expect(service.ensure(payload)).rejects.toThrow(
      'Processing job identity conflict',
    );
    expect(queue.add).not.toHaveBeenCalled();
  });
  it('should verify a concurrent add winner rather than acknowledge a foreign identity', async () => {
    queue.getJob.mockResolvedValueOnce(undefined).mockResolvedValueOnce({
      ...job,
      data: { ...payload, outboxId: randomUUID() },
    });
    await expect(service.ensure(payload)).rejects.toThrow(
      'Processing job identity conflict',
    );
    expect(queue.add).toHaveBeenCalledTimes(1);
    expect(job.retry).not.toHaveBeenCalled();
  });
  it('should bound repeated retry races and defer repair rather than kill the runtime', async () => {
    job.getState.mockResolvedValue('failed');
    job.retry.mockRejectedValue(
      Object.assign(new Error('wrong state'), { code: -3 }),
    );
    await expect(service.ensure(payload)).rejects.toThrow(
      'Processing transport unavailable',
    );
    expect(queue.getJob).toHaveBeenCalledTimes(3);
    expect(job.retry).toHaveBeenCalledTimes(3);
  });
  it('should not classify unrelated numeric script errors as retry races', async () => {
    job.getState.mockResolvedValueOnce('failed');
    job.retry.mockRejectedValueOnce(
      Object.assign(new Error('pending dependencies'), { code: -4 }),
    );
    await expect(service.ensure(payload)).rejects.toThrow(
      'Processing producer fatal failure',
    );
    expect(queue.getJob).toHaveBeenCalledTimes(1);
  });
});
