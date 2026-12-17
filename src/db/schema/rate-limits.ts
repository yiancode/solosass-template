import { bigint, index, integer, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Rate limit buckets — fixed-window counters used when Upstash Redis is not configured.
 */
export const rateLimitBucket = pgTable(
  "rate_limit_bucket",
  {
    key: text("key").notNull(),
    windowStart: bigint("window_start", { mode: "number" }).notNull(), // epoch ms
    count: integer("count").notNull().default(0),
    expiresAt: timestamp("expires_at").notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.key, table.windowStart] }),
    expiresAtIdx: index("rate_limit_bucket_expires_at_idx").on(table.expiresAt),
  })
);
