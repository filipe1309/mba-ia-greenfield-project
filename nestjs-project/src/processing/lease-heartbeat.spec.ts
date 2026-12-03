import { withLeaseHeartbeat } from './lease-heartbeat';

describe('serial lease heartbeat (offline authored)', () => {
  afterEach(() => { jest.useRealTimers(); });
  it('should renew serially, abort on ownership loss and propagate the failure', async () => {
    jest.useFakeTimers();
    const renewal = jest.fn(async () => { throw new Error('lease lost'); });
    const operation = withLeaseHeartbeat(renewal, async (signal) => {
      await new Promise<void>((resolve) => { signal.addEventListener('abort', () => { resolve(); }, { once: true }); });
    });
    const assertion = expect(operation).rejects.toThrow('lease lost');
    await jest.advanceTimersByTimeAsync(15000);
    await assertion;
    expect(renewal).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  });
  it('should cancel pending renewal after finite work without leaving an interval', async () => {
    jest.useFakeTimers();
    const renewal = jest.fn();
    await expect(withLeaseHeartbeat(renewal, async () => 42)).resolves.toBe(42);
    expect(renewal).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  });
});