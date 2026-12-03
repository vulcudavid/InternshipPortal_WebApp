/**
 * Rate limiter în memorie cu fereastră de timp și cleanup automat pentru intrările expirate.
 * Folosit pentru protecția anti-brute-force pe login și verificare OTP.
 */

interface RateLimitEntry {
  count: number;
  expiresAt: number;
}

const rateLimitStore = new Map<string, RateLimitEntry>();

export const DEFAULT_MAX_ATTEMPTS = 5;
export const DEFAULT_WINDOW_MS = 15 * 60 * 1000; // 15 minute

function pruneExpired(now: number) {
  for (const [key, entry] of rateLimitStore.entries()) {
    if (now >= entry.expiresAt) {
      rateLimitStore.delete(key);
    }
  }
}

export function isRateLimited(
  key: string,
  maxAttempts = DEFAULT_MAX_ATTEMPTS,
  windowMs = DEFAULT_WINDOW_MS,
  now = Date.now()
): { limited: boolean; remaining: number; retryAfterSeconds: number } {
  pruneExpired(now);

  const entry = rateLimitStore.get(key);
  if (!entry || now >= entry.expiresAt) {
    return {
      limited: false,
      remaining: maxAttempts,
      retryAfterSeconds: 0,
    };
  }

  const limited = entry.count >= maxAttempts;
  const remaining = Math.max(0, maxAttempts - entry.count);
  const retryAfterSeconds = limited ? Math.max(1, Math.ceil((entry.expiresAt - now) / 1000)) : 0;

  return { limited, remaining, retryAfterSeconds };
}

export function recordFailedAttempt(
  key: string,
  maxAttempts = DEFAULT_MAX_ATTEMPTS,
  windowMs = DEFAULT_WINDOW_MS,
  now = Date.now()
): { limited: boolean; count: number; retryAfterSeconds: number } {
  pruneExpired(now);

  const existing = rateLimitStore.get(key);
  if (!existing || now >= existing.expiresAt) {
    const expiresAt = now + windowMs;
    const count = 1;
    rateLimitStore.set(key, { count, expiresAt });
    const limited = count >= maxAttempts;
    return {
      limited,
      count,
      retryAfterSeconds: limited ? Math.max(1, Math.ceil(windowMs / 1000)) : 0,
    };
  }

  existing.count += 1;
  rateLimitStore.set(key, existing);
  const limited = existing.count >= maxAttempts;
  return {
    limited,
    count: existing.count,
    retryAfterSeconds: limited ? Math.max(1, Math.ceil((existing.expiresAt - now) / 1000)) : 0,
  };
}

export function resetRateLimit(key?: string): void {
  if (key === undefined) {
    rateLimitStore.clear();
    return;
  }
  rateLimitStore.delete(key);
}
