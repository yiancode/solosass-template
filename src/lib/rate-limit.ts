import { and, eq, gt, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { rateLimitBucket } from "@/db/schema/rate-limits";

/**
 * Distributed sliding-window rate limiter.
 *
 * Counts live in two adjacent fixed windows; the previous window is weighted by how much of it
 * still overlaps the sliding window. That needs one atomic increment per request, so it is
 * correct across serverless instances without Lua scripts or locks.
 *
 * Storage: Upstash Redis over REST when configured, Postgres otherwise. The in-memory store is
 * only ever selected under the Node test runner.
 */

export interface RateLimitConfig {
  /** Maximum number of requests in the window */
  maxRequests: number;
  /** Window size in seconds */
  windowSeconds: number;
}

export interface RateLimitResult {
  success: boolean;
  remaining: number;
  /** Seconds until it is worth retrying */
  reset: number;
}

export interface RateLimitReservation extends RateLimitResult {
  /** Give the slot back, e.g. because the work failed. Safe to call more than once. */
  release: () => void;
}

export interface RateLimitStore {
  /** Atomically count a hit; returns the new current count and the previous window's count. */
  increment(
    key: string,
    windowStart: number,
    windowMs: number
  ): Promise<{ current: number; previous: number }>;
  /** Undo one hit. */
  decrement(key: string, windowStart: number): Promise<void>;
}

const DEFAULT_CONFIG: RateLimitConfig = { maxRequests: 20, windowSeconds: 60 };

export class MemoryRateLimitStore implements RateLimitStore {
  private counts = new Map<string, number>();

  private prune(now = Date.now()) {
    if (this.counts.size <= 5000) return;
    for (const key of this.counts.keys()) {
      const stamp = Number(key.slice(key.lastIndexOf(":") + 1));
      if (Number.isFinite(stamp) && stamp < now - 3_600_000) this.counts.delete(key);
    }
    while (this.counts.size > 5000) this.counts.delete(this.counts.keys().next().value as string);
  }

  async increment(key: string, windowStart: number, windowMs: number) {
    const current = (this.counts.get(`${key}:${windowStart}`) ?? 0) + 1;
    this.counts.set(`${key}:${windowStart}`, current);
    this.prune();
    return { current, previous: this.counts.get(`${key}:${windowStart - windowMs}`) ?? 0 };
  }

  async decrement(key: string, windowStart: number) {
    const bucket = `${key}:${windowStart}`;
    this.counts.set(bucket, Math.max(0, (this.counts.get(bucket) ?? 0) - 1));
  }
}

export class UpstashRateLimitStore implements RateLimitStore {
  constructor(
    private readonly url: string,
    private readonly token: string
  ) {}

  private async pipeline(commands: (string | number)[][]): Promise<unknown[]> {
    const res = await fetch(`${this.url.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) throw new Error(`Upstash responded with ${res.status}`);
    const results = (await res.json()) as { result?: unknown; error?: string }[];
    return results.map((item) => {
      if (item.error) throw new Error(`Upstash error: ${item.error}`);
      return item.result;
    });
  }

  async increment(key: string, windowStart: number, windowMs: number) {
    const bucket = `rl:${key}:${windowStart}`;
    const [current, , previous] = await this.pipeline([
      ["INCR", bucket],
      ["PEXPIRE", bucket, windowMs * 2],
      ["GET", `rl:${key}:${windowStart - windowMs}`],
    ]);
    return { current: Number(current), previous: Number(previous ?? 0) };
  }

  async decrement(key: string, windowStart: number) {
    await this.pipeline([["DECR", `rl:${key}:${windowStart}`]]);
  }
}

export class PostgresRateLimitStore implements RateLimitStore {
  async increment(key: string, windowStart: number, windowMs: number) {
    const [[bucket], [previous]] = await Promise.all([
      db
        .insert(rateLimitBucket)
        .values({ key, windowStart, count: 1, expiresAt: new Date(windowStart + windowMs * 2) })
        .onConflictDoUpdate({
          target: [rateLimitBucket.key, rateLimitBucket.windowStart],
          set: { count: sql`${rateLimitBucket.count} + 1` },
        })
        .returning({ count: rateLimitBucket.count }),
      db
        .select({ count: rateLimitBucket.count })
        .from(rateLimitBucket)
        .where(
          and(eq(rateLimitBucket.key, key), eq(rateLimitBucket.windowStart, windowStart - windowMs))
        ),
    ]);
    return { current: bucket.count, previous: previous?.count ?? 0 };
  }

  async decrement(key: string, windowStart: number) {
    await db
      .update(rateLimitBucket)
      .set({ count: sql`${rateLimitBucket.count} - 1` })
      .where(
        and(
          eq(rateLimitBucket.key, key),
          eq(rateLimitBucket.windowStart, windowStart),
          gt(rateLimitBucket.count, 0)
        )
      );
  }
}

/** Delete buckets that can no longer influence a decision. Called from the daily cron. */
export async function purgeExpiredRateLimitBuckets(now = new Date()): Promise<void> {
  await db.delete(rateLimitBucket).where(lt(rateLimitBucket.expiresAt, now));
}

const postgresStore = new PostgresRateLimitStore();
let testStore: RateLimitStore | undefined;
const memoryFallback = new MemoryRateLimitStore();

/** Stores in order of preference; later entries are used if an earlier one is unreachable. */
function resolveStores(): RateLimitStore[] {
  if (process.env.NODE_TEST_CONTEXT) {
    testStore ??= new MemoryRateLimitStore();
    return [testStore];
  }
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token
    ? [new UpstashRateLimitStore(url, token), postgresStore, memoryFallback]
    : [postgresStore, memoryFallback];
}

/**
 * Pure sliding-window decision. `current` already includes the request being decided.
 */
export function evaluateWindow(
  counts: { current: number; previous: number },
  config: RateLimitConfig,
  windowStart: number,
  now: number
): RateLimitResult {
  const windowMs = config.windowSeconds * 1000;
  const overlap = Math.max(0, 1 - (now - windowStart) / windowMs);
  const used = counts.previous * overlap + counts.current;
  return {
    success: used <= config.maxRequests,
    remaining: Math.max(0, Math.floor(config.maxRequests - used)),
    reset: Math.max(1, Math.ceil((windowStart + windowMs - now) / 1000)),
  };
}

/**
 * Take a slot that can be handed back with `release()` if the work does not happen.
 */
export async function reserveRateLimit(
  identifier: string,
  config: RateLimitConfig = DEFAULT_CONFIG,
  options: { stores?: RateLimitStore[]; now?: number } = {}
): Promise<RateLimitReservation> {
  const now = options.now ?? Date.now();
  const windowMs = config.windowSeconds * 1000;
  const windowStart = Math.floor(now / windowMs) * windowMs;

  for (const store of options.stores ?? resolveStores()) {
    try {
      const counts = await store.increment(identifier, windowStart, windowMs);
      const result = evaluateWindow(counts, config, windowStart, now);

      const undo = () =>
        store.decrement(identifier, windowStart).catch((error) => {
          console.error("[RateLimit] Failed to release slot:", error);
        });

      // Rejected attempts must not count, or a retrying client would lock itself out.
      if (!result.success) {
        await undo();
        return { ...result, release: () => {} };
      }

      let released = false;
      return {
        ...result,
        release: () => {
          if (released) return;
          released = true;
          void undo();
        },
      };
    } catch (error) {
      console.error("[RateLimit] Store unavailable:", error);
    }
  }

  // No store reachable. Fail open: an outage of the limiter should not take the product down.
  return {
    success: true,
    remaining: config.maxRequests - 1,
    reset: config.windowSeconds,
    release: () => {},
  };
}

/**
 * Count a request against a limit.
 *
 * @param identifier - Unique identifier, e.g. `waitlist:203.0.113.7`
 */
export async function checkRateLimit(
  identifier: string,
  config: RateLimitConfig = DEFAULT_CONFIG
): Promise<RateLimitResult> {
  const { success, remaining, reset } = await reserveRateLimit(identifier, config);
  return { success, remaining, reset };
}

/**
 * Create rate limit headers for the response.
 */
export function rateLimitHeaders(
  result: RateLimitResult,
  maxRequests: number
): Record<string, string> {
  return {
    "X-RateLimit-Limit": String(maxRequests),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(result.reset),
    ...(result.success ? {} : { "Retry-After": String(result.reset) }),
  };
}
