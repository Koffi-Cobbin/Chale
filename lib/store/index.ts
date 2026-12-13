import { Redis } from "@upstash/redis";
import { env } from "../env";

/** Storage boundary. Swap the implementation (e.g. Postgres) without touching modules. */
export interface Store {
  /** Set only if absent. Returns true if this call created the key. */
  setIfAbsent(key: string, value: string, ttlSec?: number): Promise<boolean>;
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSec?: number): Promise<void>;
  del(key: string): Promise<void>;
  incr(key: string): Promise<number>;
}

let store: Store | undefined;
export function getStore(): Store {
  if (!store) {
    const e = env();
    if (e.STORE_DRIVER === "memory" && process.env.NODE_ENV !== "production") {
      store = createMemoryStore();
    } else {
      if (!e.UPSTASH_REDIS_REST_URL || !e.UPSTASH_REDIS_REST_TOKEN) {
        throw new Error("UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are required");
      }
      store = createRedisStore(new Redis({ url: e.UPSTASH_REDIS_REST_URL, token: e.UPSTASH_REDIS_REST_TOKEN }));
    }
  }
  return store;
}

export function createRedisStore(redis: Redis): Store {
  return {
    async setIfAbsent(key, value, ttlSec) {
      const r = ttlSec
        ? await redis.set(key, value, { nx: true, ex: ttlSec })
        : await redis.set(key, value, { nx: true });
      return r === "OK";
    },
    async get(key) {
      const v = await redis.get<string | number | null>(key);
      return v === null || v === undefined ? null : String(v);
    },
    async set(key, value, ttlSec) {
      await redis.set(key, value, ttlSec ? { ex: ttlSec } : undefined);
    },
    async del(key) {
      await redis.del(key);
    },
    async incr(key) {
      return redis.incr(key);
    },
  };
}

/** In-memory store for tests and the local simulator. */
export function createMemoryStore(): Store {
  const m = new Map<string, string>();
  return {
    async setIfAbsent(k, v) { if (m.has(k)) return false; m.set(k, v); return true; },
    async get(k) { return m.get(k) ?? null; },
    async set(k, v) { m.set(k, v); },
    async del(k) { m.delete(k); },
    async incr(k) { const n = Number(m.get(k) ?? 0) + 1; m.set(k, String(n)); return n; },
  };
}
