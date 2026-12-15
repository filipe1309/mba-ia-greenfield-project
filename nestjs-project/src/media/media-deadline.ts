/** Overall budgets are not limited by the delay of a single Node timer. */
export function mediaDeadline(budgetMs: number): number {
  const now = Date.now();
  if (
    !Number.isSafeInteger(budgetMs) ||
    budgetMs <= 0 ||
    !Number.isSafeInteger(now) ||
    now < 0 ||
    budgetMs > Number.MAX_SAFE_INTEGER - now
  )
    throw new Error('Invalid media deadline');
  return now + budgetMs;
}

/** One owned timer at a time; cancellation also cancels a rearmed interval. */
export function scheduleMediaDeadline(
  deadline: number,
  expired: () => void,
): () => void {
  if (!Number.isSafeInteger(deadline) || deadline < 0)
    throw new Error('Invalid media deadline');
  let timer: ReturnType<typeof setTimeout> | undefined;
  let canceled = false;
  const arm = () => {
    if (canceled) return;
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      canceled = true;
      expired();
      return;
    }
    timer = setTimeout(arm, Math.min(remaining, 2_147_483_647));
  };
  arm();
  return () => {
    canceled = true;
    if (timer !== undefined) clearTimeout(timer);
  };
}
