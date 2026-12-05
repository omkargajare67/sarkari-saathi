/**
 * Lightweight single-slot concurrency limiter (no unbounded queue).
 * Rejects concurrent callers immediately so callers can return HTTP 429 + Retry-After.
 */
export function createConcurrencyLimiter(maxConcurrent = 1) {
  let activeCount = 0;

  return {
    tryAcquire() {
      if (activeCount >= maxConcurrent) {
        return false;
      }
      activeCount += 1;
      return true;
    },
    release() {
      if (activeCount > 0) {
        activeCount -= 1;
      }
    },
    getActiveCount() {
      return activeCount;
    },
  };
}
