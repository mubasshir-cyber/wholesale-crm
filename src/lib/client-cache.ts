"use client";

const cache = new Map<string, { data: unknown; ts: number }>();
const DEFAULT_TTL_MS = 300_000;
const STORAGE_PREFIX = "wcrm_cache_v1:";

export function getClientCache<T>(key: string, ttlMs = DEFAULT_TTL_MS): T | null {
  const now = Date.now();
  const entry = cache.get(key);
  if (entry) {
    if (now - entry.ts <= ttlMs) {
      return entry.data as T;
    }
    cache.delete(key);
  }

  if (typeof window !== "undefined") {
    try {
      const raw = window.sessionStorage.getItem(`${STORAGE_PREFIX}${key}`);
      if (raw) {
        const parsed = JSON.parse(raw) as { data: T; ts: number };
        if (parsed && now - parsed.ts <= ttlMs) {
          cache.set(key, parsed);
          return parsed.data;
        }
        window.sessionStorage.removeItem(`${STORAGE_PREFIX}${key}`);
      }
    } catch {
      // Ignore storage errors
    }
  }

  return null;
}

export function setClientCache<T>(key: string, data: T): void {
  const entry = { data, ts: Date.now() };
  cache.set(key, entry);
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(
        `${STORAGE_PREFIX}${key}`,
        JSON.stringify(entry)
      );
    } catch {
      // Ignore quota errors
    }
  }
}

export function invalidateClientCache(prefix?: string): void {
  if (!prefix) {
    cache.clear();
    if (typeof window !== "undefined") {
      try {
        const toRemove: string[] = [];
        for (let i = 0; i < window.sessionStorage.length; i++) {
          const k = window.sessionStorage.key(i);
          if (k?.startsWith(STORAGE_PREFIX)) toRemove.push(k);
        }
        for (const k of toRemove) window.sessionStorage.removeItem(k);
      } catch {
        // Ignore storage errors
      }
    }
    return;
  }

  for (const key of cache.keys()) {
    if (key.startsWith(prefix)) {
      cache.delete(key);
    }
  }
  if (typeof window !== "undefined") {
    try {
      const fullPrefix = `${STORAGE_PREFIX}${prefix}`;
      const toRemove: string[] = [];
      for (let i = 0; i < window.sessionStorage.length; i++) {
        const k = window.sessionStorage.key(i);
        if (k?.startsWith(fullPrefix)) toRemove.push(k);
      }
      for (const k of toRemove) window.sessionStorage.removeItem(k);
    } catch {
      // Ignore storage errors
    }
  }
}
