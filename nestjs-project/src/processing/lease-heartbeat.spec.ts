import { withLeaseHeartbeat } from './lease-heartbeat';

describe('serial lease heartbeat (offline authored)', () => {
  afterEach(() => {
    jest.useRealTimers();
  });
  it('should renew serially, abort on ownership loss and propagate the failure', async () => {
    jest.useFakeTimers();
    const renewal = jest.fn(() => {
      return Promise.reject(new Error('lease lost'));
    });
    const operation = withLeaseHeartbeat(renewal, async (signal) => {
      await new Promise<void>((resolve) => {
        signal.addEventListener(
          'abort',
          () => {
            resolve();
          },
          { once: true },
        );
      });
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
    await expect(
      withLeaseHeartbeat(renewal, () => Promise.resolve(42)),
    ).resolves.toBe(42);
    expect(renewal).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  });
  it('should join concurrent renewal and retain its failure over a work failure', async () => {
    jest.useFakeTimers();
    let failRenewal: ((error: Error) => void) | undefined;
    let failWork: ((error: Error) => void) | undefined;
    const renewal = () =>
      new Promise<void>((_, reject) => {
        failRenewal = reject;
      });
    const work = () =>
      new Promise<void>((_, reject) => {
        failWork = reject;
      });
    const operation = withLeaseHeartbeat(renewal, work);
    const assertion = expect(operation).rejects.toThrow('renewal failure');
    await jest.advanceTimersByTimeAsync(15000);
    if (!failRenewal || !failWork) throw new Error('Operations not started');
    failWork(new Error('work failure'));
    failRenewal(new Error('renewal failure'));
    await assertion;
    expect(jest.getTimerCount()).toBe(0);
  });
  it('should preserve a non-Error rejection as the cause of a propagated Error', async () => {
    const work = jest
      .fn<Promise<void>, []>()
      .mockRejectedValue('non-Error work failure');
    await expect(
      withLeaseHeartbeat(() => Promise.resolve(), work),
    ).rejects.toMatchObject({
      message: 'Lease work failed',
      cause: 'non-Error work failure',
    });
  });
});
