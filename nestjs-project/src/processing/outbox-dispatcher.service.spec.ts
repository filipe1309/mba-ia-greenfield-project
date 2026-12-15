import { Test, type TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { OutboxDispatcherService } from './outbox-dispatcher.service';
import { ProcessingOutboxStoreService } from '../videos/processing-outbox-store.service';
import { ProcessingQueueService } from './processing-queue.service';
import { ProcessingTransportError } from './processing-job';

describe('OutboxDispatcherService (offline authored)', () => {
  let module: TestingModule;
  let service: OutboxDispatcherService;
  const payload = {
    version: 1 as const,
    videoId: randomUUID(),
    outboxId: randomUUID(),
    generation: 1,
    originalKey: 'original/object',
  };
  const claim = { payload, token: randomUUID() };
  const store = {
    claim: jest.fn(),
    heartbeat: jest.fn(),
    dispatched: jest.fn(),
    defer: jest.fn(),
  };
  const queue = { ensure: jest.fn() };
  beforeEach(async () => {
    jest.clearAllMocks();
    store.claim.mockResolvedValue(null);
    store.heartbeat.mockResolvedValue(undefined);
    store.dispatched.mockResolvedValue(undefined);
    store.defer.mockResolvedValue(undefined);
    queue.ensure.mockResolvedValue(undefined);
    module = await Test.createTestingModule({
      providers: [
        OutboxDispatcherService,
        { provide: ProcessingOutboxStoreService, useValue: store },
        { provide: ProcessingQueueService, useValue: queue },
      ],
    }).compile();
    service = module.get(OutboxDispatcherService);
  });
  afterEach(async () => {
    await module.close();
  });
  it('should publish outside a claim transaction and mark only after broker confirmation', async () => {
    store.claim.mockResolvedValueOnce(claim);
    await service.cycle();
    expect(queue.ensure).toHaveBeenCalledWith(payload);
    expect(store.dispatched).toHaveBeenCalledWith(claim);
    expect(queue.ensure.mock.invocationCallOrder[0]).toBeLessThan(
      store.dispatched.mock.invocationCallOrder[0],
    );
  });
  it('should retain and defer an intent on broker outage, then propagate a sanitized error', async () => {
    store.claim.mockResolvedValueOnce(claim);
    queue.ensure.mockRejectedValueOnce(new ProcessingTransportError());
    await expect(service.cycle()).rejects.toThrow(
      'Processing transport unavailable',
    );
    expect(store.defer).toHaveBeenCalledWith(claim);
    expect(store.dispatched).not.toHaveBeenCalled();
  });
  it('should propagate fatal persistence or invalid-intent errors rather than treat them as broker outage', async () => {
    store.claim.mockRejectedValueOnce(new Error('database fatal'));
    await expect(service.cycle()).rejects.toThrow('database fatal');
    expect(store.defer).not.toHaveBeenCalled();
    expect(queue.ensure).not.toHaveBeenCalled();
  });
  it('should bound a cycle and reject overlapping cycles rather than create async interval overlap', async () => {
    store.claim.mockResolvedValue(claim);
    await service.cycle();
    expect(store.claim).toHaveBeenCalledTimes(10);
    let release!: () => void;
    queue.ensure.mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
    });
    const active = service.cycle();
    // Let the first asynchronous claim reach the queue collaborator.
    await Promise.resolve();
    await expect(service.cycle()).rejects.toThrow(
      'Dispatcher cycle already running',
    );
    release();
    await active;
  });
});
