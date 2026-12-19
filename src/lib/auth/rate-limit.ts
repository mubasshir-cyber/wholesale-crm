interface RateLimitEntry {
  attempts: number[];
}

const store = new Map<string, RateLimitEntry>();
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS = 5;

export function checkLoginRateLimit(key: string): {
  allowed: boolean;
  retryAfterSeconds?: number;
} {
  const now = Date.now();
  const entry = store.get(key);
  if (!entry) {
    return { allowed: true };
  }

  const recent = entry.attempts.filter((ts) => now - ts < WINDOW_MS);
  if (recent.length === 0) {
    store.delete(key);
    return { allowed: true };
  }

  entry.attempts = recent;

  if (recent.length >= MAX_ATTEMPTS) {
    const oldest = recent[0];
    const retryAfterSeconds = Math.ceil((WINDOW_MS - (now - oldest)) / 1000);
    return { allowed: false, retryAfterSeconds };
  }

  return { allowed: true };
}

export function recordFailedLoginAttempt(key: string): void {
  const now = Date.now();
  const entry = store.get(key) ?? { attempts: [] };
  entry.attempts = [...entry.attempts.filter((ts) => now - ts < WINDOW_MS), now];
  store.set(key, entry);
}

export function clearLoginRateLimit(key: string): void {
  store.delete(key);
}
