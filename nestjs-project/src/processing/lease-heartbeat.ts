import { PHASE03_DEFAULTS as defaults } from '../config/phase03.constants';

// One serial renewal at a time; no async setInterval. A failed renewal aborts
// cooperative I/O and is propagated even if that I/O subsequently resolves.
export async function withLeaseHeartbeat<T>(
  heartbeat: () => Promise<void>,
  work: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  let done = false;
  let failure: Error | undefined;
  let wake: (() => void) | undefined;
  const renew = async (): Promise<void> => {
    while (!done) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, defaults.heartbeatSeconds * 1000);
        wake = () => {
          clearTimeout(timer);
          resolve();
        };
      });
      if (done) break;
      try {
        await heartbeat();
      } catch (error) {
        failure =
          error instanceof Error
            ? error
            : new Error('Lease renewal failed', { cause: error });
        controller.abort();
        break;
      }
    }
  };
  const renewing = renew();
  let outcome: { ok: true; result: T } | { ok: false; error: Error };
  try {
    outcome = { ok: true, result: await work(controller.signal) };
  } catch (error) {
    outcome = {
      ok: false,
      error:
        error instanceof Error
          ? error
          : new Error('Lease work failed', { cause: error }),
    };
  }
  done = true;
  wake?.();
  await renewing;
  // Renewal failure retains priority over work, including concurrent completion.
  if (failure) throw failure;
  if (!outcome.ok) throw outcome.error;
  return outcome.result;
}
