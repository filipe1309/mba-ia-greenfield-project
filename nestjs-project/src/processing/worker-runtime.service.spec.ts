import { Test, type TestingModule } from '@nestjs/testing';
import { Worker } from 'bullmq';
import queueConfig from '../config/queue.config';
import { PHASE03_DEFAULTS as defaults } from '../config/phase03.constants';
import { OutboxDispatcherService } from './outbox-dispatcher.service';
import { ProcessingQueueService } from './processing-queue.service';
import { VideoProcessingService } from './video-processing.service';
import { WorkerLifecycleService } from './worker-lifecycle.service';
import { WorkerRuntimeService } from './worker-runtime.service';
import { MEDIA_PROCESSOR } from './processing-media';

jest.mock('bullmq', () => ({
  ...jest.requireActual<typeof import('bullmq')>('bullmq'),
  Worker: jest.fn(),
}));

// Review regressions authored first; NOT executed under offline approval.
describe('WorkerRuntimeService broker recovery', () => {
  let module: TestingModule;
  let runtime: WorkerRuntimeService;
  let listener: (error: Error) => void;
  let finish: () => void;
  const dispatcher = { cycle: jest.fn() };
  const worker = {
    on: jest.fn(),
    run: jest.fn(),
    pause: jest.fn(),
    close: jest.fn(),
  };
  const queue = { start: jest.fn(), close: jest.fn() };
  beforeEach(async () => {
    jest.useFakeTimers();
    jest.resetAllMocks();
    worker.on.mockImplementation(
      (_event: string, handler: (error: Error) => void) => {
        listener = handler;
      },
    );
    worker.run.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    worker.close.mockImplementation(() => {
      finish?.();
      return Promise.resolve();
    });
    (Worker as jest.MockedClass<typeof Worker>).mockImplementation(
      () => worker as unknown as Worker,
    );
    module = await Test.createTestingModule({
      providers: [
        WorkerRuntimeService,
        WorkerLifecycleService,
        { provide: OutboxDispatcherService, useValue: dispatcher },
        { provide: ProcessingQueueService, useValue: queue },
        { provide: VideoProcessingService, useValue: { process: jest.fn() } },
        {
          provide: MEDIA_PROCESSOR,
          useValue: { admit: jest.fn(), execute: jest.fn(), cancel: jest.fn() },
        },
        {
          provide: queueConfig.KEY,
          useValue: { redis: { host: 'redis', port: 6379 } },
        },
      ],
    }).compile();
    runtime = module.get(WorkerRuntimeService);
  });
  afterEach(async () => {
    runtime.requestStop();
    await module.close();
    jest.useRealTimers();
  });
  it('should keep polling after Redis refusal at startup and a reset after dispatch', async () => {
    await module.init();
    listener(
      Object.assign(new Error('redis://secret'), { code: 'ECONNREFUSED' }),
    );
    await jest.advanceTimersByTimeAsync(defaults.reconcileSeconds * 1000);
    expect(dispatcher.cycle).toHaveBeenCalledTimes(2);
    listener(
      Object.assign(new Error('private connection'), { code: 'ECONNRESET' }),
    );
    await jest.advanceTimersByTimeAsync(defaults.reconcileSeconds * 1000);
    expect(dispatcher.cycle).toHaveBeenCalledTimes(3);
    runtime.requestStop();
    await expect(runtime.wait()).resolves.toBeUndefined();
  });
  it('should restart an exited consumer after a bounded transport delay without overlapping run calls', async () => {
    worker.run.mockRejectedValueOnce(
      Object.assign(new Error('offline startup'), { code: 'ECONNREFUSED' }),
    );
    await module.init();
    await jest.advanceTimersByTimeAsync(defaults.reconcileSeconds * 1000 - 1);
    expect(worker.run).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    expect(worker.run).toHaveBeenCalledTimes(2);
    runtime.requestStop();
    await expect(runtime.wait()).resolves.toBeUndefined();
  });
  it('should retain fatal handling for unknown consumer errors', async () => {
    await module.init();
    listener(new TypeError('incompatible implementation with secret'));
    await expect(runtime.wait()).rejects.toThrow('Worker fatal failure');
  });
});
