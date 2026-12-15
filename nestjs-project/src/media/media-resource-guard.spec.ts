import { MediaResourceGuard } from './media-resource-guard';
import type { ResourceTarget } from '../processing/resource-admission.types';

describe('MediaResourceGuard', () => {
  const target: ResourceTarget = {
    name: 'scratch',
    path: '/scratch',
    deviceGroup: 'host',
    expectedDevice: '123',
    expectedUid: 1000,
    budget: 'host',
    initialAvailableBytes: 1000n,
    otherGrowthBytes: 0n,
  };
  const signal = new AbortController().signal;
  it('should refuse absent capacity evidence instead of borrowing the upload reservation', () => {
    expect(
      () =>
        new MediaResourceGuard({ inspect: jest.fn() }, [], () =>
          Promise.resolve(true),
        ),
    ).toThrow();
  });
  it('should reject pressure and fence loss, propagating filesystem EIO', async () => {
    const inspect = jest.fn(() =>
      Promise.resolve({
        device: '123',
        uid: 1000,
        availableBytes: 99n,
      }),
    );
    const live = jest.fn(() => Promise.resolve(true));
    const guard = new MediaResourceGuard(
      { inspect },
      [{ target, minimumAvailableBytes: 100n }],
      live,
    );
    await expect(guard.check(signal)).rejects.toThrow(
      'Media resource check failed',
    );
    inspect.mockResolvedValue({
      device: '123',
      uid: 1000,
      availableBytes: 101n,
    });
    live.mockResolvedValue(false);
    await expect(guard.check(signal)).rejects.toThrow();
    live.mockResolvedValue(true);
    inspect.mockRejectedValue(new Error('EIO'));
    await expect(guard.check(signal)).rejects.toThrow();
  });
  it('should check all provided host/VM targets and recheck fence after observations', async () => {
    const inspect = jest.fn(() =>
      Promise.resolve({
        device: '123',
        uid: 1000,
        availableBytes: 101n,
      }),
    );
    const live = jest.fn(() => Promise.resolve(true));
    const guard = new MediaResourceGuard(
      { inspect },
      [
        { target, minimumAvailableBytes: 100n },
        {
          target: {
            ...target,
            name: 'vm',
            path: '/vm',
            deviceGroup: 'vm',
            budget: 'vm',
          },
          minimumAvailableBytes: 100n,
        },
      ],
      live,
    );
    await expect(guard.check(signal)).resolves.toBeUndefined();
    expect(inspect).toHaveBeenCalledTimes(2);
    expect(live).toHaveBeenCalledTimes(2);
  });
});
