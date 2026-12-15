import { Test } from '@nestjs/testing';
import { WorkerLifecycleService } from './worker-lifecycle.service';

describe('WorkerLifecycleService (offline authored)', () => {
  it('should drain before closing and preserve cancellation errors', async () => {
    const module = await Test.createTestingModule({
      providers: [WorkerLifecycleService],
    }).compile();
    try {
      const lifecycle = module.get(WorkerLifecycleService);
      const order: string[] = [];
      await lifecycle.shutdown(
        () => {
          order.push('drain');
          return Promise.resolve();
        },
        () => {
          order.push('cancel');
          return Promise.resolve();
        },
        () => {
          order.push('close');
          return Promise.resolve();
        },
      );
      expect(order).toEqual(['drain', 'close']);
      await expect(
        lifecycle.shutdown(
          () => {
            return Promise.reject(new Error('drain failure'));
          },
          () => {
            return Promise.reject(new Error('cancel failure'));
          },
          async () => {},
        ),
      ).rejects.toThrow('cancel failure');
    } finally {
      await module.close();
    }
  });
  it('should enforce finite waits without waiting for an unresolved operation', async () => {
    jest.useFakeTimers();
    const module = await Test.createTestingModule({
      providers: [WorkerLifecycleService],
    }).compile();
    try {
      const lifecycle = module.get(WorkerLifecycleService);
      const pending = lifecycle.bounded(new Promise<void>(() => {}), 10);
      const assertion = expect(pending).rejects.toThrow(
        'Worker deadline exceeded',
      );
      await jest.advanceTimersByTimeAsync(10);
      await assertion;
    } finally {
      await module.close();
      jest.useRealTimers();
    }
  });
});
