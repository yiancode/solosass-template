import { and, asc, count, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { aiUsageLog } from "@/db/schema/ai";

/**
 * Rate limiter for API routes.
 *
 * For AI endpoints we use Postgres-backed counting via ai_usage_log, which works
 * across multiple app instances.
 * For non-AI identifiers we keep an in-memory fallback.
 */

interface RateLimitEntry {
  timestamps: number[];
}

const store = new Map<string, RateLimitEntry>();

// Clean up old entries every 5 minutes
setInterval(
  () => {
    const now = Date.now();
    for (const [key, entry] of store.entries()) {
      entry.timestamps = entry.timestamps.filter((t) => now - t < 60000);
      if (entry.timestamps.length === 0) {
        store.delete(key);
      }
    }
  },
  5 * 60 * 1000
);

interface RateLimitConfig {
  /** Maximum number of requests in the window */
  maxRequests: number;
  /** Window size in seconds */
  windowSeconds: number;
}

interface RateLimitResult {
  success: boolean;
  remaining: number;
  reset: number;
}

/**
 * Check rate limit for a given identifier.
 *
 * @param identifier - Unique identifier (e.g., userId, IP)
 * @param config - Rate limit configuration
 * @returns Rate limit result
 */
export async function checkRateLimit(
  identifier: string,
  config: RateLimitConfig = { maxRequests: 20, windowSeconds: 60 }
): Promise<RateLimitResult> {
  const now = Date.now();
  const windowMs = config.windowSeconds * 1000;
  const [scope, userId] = identifier.split(":");

  // Distributed limiter for AI routes.
  if ((scope === "ai-chat" || scope === "ai-image") && userId) {
    const feature = scope === "ai-chat" ? "chat" : "image";
    const windowStart = new Date(now - windowMs);

    const [usage] = await db
      .select({ total: count() })
      .from(aiUsageLog)
      .where(
        and(
          eq(aiUsageLog.userId, userId),
          eq(aiUsageLog.feature, feature),
          gte(aiUsageLog.createdAt, windowStart)
        )
      );

    const used = Number(usage?.total ?? 0);
    if (used >= config.maxRequests) {
      const [oldest] = await db
        .select({ createdAt: aiUsageLog.createdAt })
        .from(aiUsageLog)
        .where(
          and(
            eq(aiUsageLog.userId, userId),
            eq(aiUsageLog.feature, feature),
            gte(aiUsageLog.createdAt, windowStart)
          )
        )
        .orderBy(asc(aiUsageLog.createdAt))
        .limit(1);

      const reset = oldest?.createdAt
        ? Math.max(1, Math.ceil((oldest.createdAt.getTime() + windowMs - now) / 1000))
        : config.windowSeconds;

      return {
        success: false,
        remaining: 0,
        reset,
      };
    }

    return {
      success: true,
      remaining: config.maxRequests - used,
      reset: config.windowSeconds,
    };
  }

  // In-memory fallback for non-AI identifiers.
  let entry = store.get(identifier);
  if (!entry) {
    entry = { timestamps: [] };
    store.set(identifier, entry);
  }

  // Remove timestamps outside the window
  entry.timestamps = entry.timestamps.filter((t) => now - t < windowMs);

  if (entry.timestamps.length >= config.maxRequests) {
    const oldestInWindow = entry.timestamps[0];
    const reset = oldestInWindow + windowMs;
    return {
      success: false,
      remaining: 0,
      reset: Math.ceil((reset - now) / 1000),
    };
  }

  entry.timestamps.push(now);
  return {
    success: true,
    remaining: config.maxRequests - entry.timestamps.length,
    reset: config.windowSeconds,
  };
}

/**
 * Create rate limit headers for the response.
 */
export function rateLimitHeaders(result: RateLimitResult, maxRequests: number): HeadersInit {
  return {
    "X-RateLimit-Limit": String(maxRequests),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(result.reset),
  };
}
