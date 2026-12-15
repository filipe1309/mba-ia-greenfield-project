import {
  checkGuard,
  MediaProcessError,
  type MediaIoGuard,
} from './media-process';

export interface MediaInspectionContext {
  readonly signal: AbortSignal;
  readonly deadline: number;
  readonly guard: MediaIoGuard;
}

/** Check between filesystem calls/boxes, not a race against owned I/O. A
 * blocked open/stat/read/close stays pending: only a trusted external watchdog
 * can terminate the container; a deadline never proves I/O quiescence. */
export async function checkInspection(
  context: MediaInspectionContext,
): Promise<void> {
  const check = () => {
    if (context.signal.aborted) throw new MediaProcessError('ABORT');
    if (!Number.isSafeInteger(context.deadline) || context.deadline < 0)
      throw new Error('Invalid media deadline');
    if (Date.now() >= context.deadline) throw new MediaProcessError('TIMEOUT');
  };
  check();
  await checkGuard(context.guard, context.signal);
  check();
}
