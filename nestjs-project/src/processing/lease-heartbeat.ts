import { PHASE03_DEFAULTS as defaults } from '../config/phase03.constants';

// One serial renewal at a time; no async setInterval. A failed renewal aborts
// cooperative I/O and is propagated even if that I/O subsequently resolves.
export async function withLeaseHeartbeat<T>(
  heartbeat: () => Promise<void>,
  work: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  let done = false;
  let failure: unknown;
  let wake: (() => void) | undefined;
  const renew = async (): Promise<void> => {
    while (!done) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, defaults.heartbeatSeconds * 1000);
        wake = () => { clearTimeout(timer); resolve(); };
      });
      if (done) break;
      try { await heartbeat(); }
      catch (error) { failure = error; controller.abort(); break; }
    }
  };
  const renewing = renew();
  try {
    const result = await work(controller.signal);
    if (failure) throw failure;
    return result;
  } finally {
    done = true;
    wake?.();
    await renewing;
    // A renewal concurrent with the completion must not be silently lost.
    if (failure) throw failure;
  }
}