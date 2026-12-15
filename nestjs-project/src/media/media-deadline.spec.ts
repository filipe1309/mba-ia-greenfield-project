import { mediaDeadline, scheduleMediaDeadline } from './media-deadline';

describe('media absolute deadlines', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(0);
  });
  afterEach(() => jest.useRealTimers());

  it('should chain bounded timers without expiring or clamping the intended budget at the timer boundary', async () => {
    const expired = jest.fn();
    const deadline = mediaDeadline(2_147_483_647 + 123);
    const cancel = scheduleMediaDeadline(deadline, expired);
    await jest.advanceTimersByTimeAsync(2_147_483_647);
    expect(expired).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(1);
    await jest.advanceTimersByTimeAsync(122);
    expect(expired).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    expect(expired).toHaveBeenCalledTimes(1);
    cancel();
    expect(jest.getTimerCount()).toBe(0);
  });

  it.each([false, true])(
    'should remove the owned timer when canceled, including after rearming=%s',
    async (rearm) => {
      const expired = jest.fn();
      const cancel = scheduleMediaDeadline(
        mediaDeadline(2_147_483_647 + 123),
        expired,
      );
      if (rearm) await jest.advanceTimersByTimeAsync(2_147_483_647);
      cancel();
      cancel();
      expect(jest.getTimerCount()).toBe(0);
      await jest.advanceTimersByTimeAsync(1_000);
      expect(expired).not.toHaveBeenCalled();
    },
  );

  it('should reject only unsafe/unrepresentable arithmetic rather than a timer-sized duration quota', () => {
    expect(mediaDeadline(2_160_000_000)).toBe(2_160_000_000);
    for (const budget of [
      Infinity,
      NaN,
      0,
      -1,
      1.5,
      Number.MAX_SAFE_INTEGER + 1,
    ]) {
      expect(() => mediaDeadline(budget)).toThrow('Invalid media deadline');
    }
    jest.setSystemTime(1);
    expect(() => mediaDeadline(Number.MAX_SAFE_INTEGER)).toThrow(
      'Invalid media deadline',
    );
    expect(jest.getTimerCount()).toBe(0);
  });
});
