import { index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth";

/**
 * Coupons — admin-created coupon codes that grant credits to users.
 */
export const coupon = pgTable(
  "coupon",
  {
    id: text("id").primaryKey(),
    // Uppercase alphanumeric code, e.g. "LAUNCH100"
    code: text("code").notNull().unique(),
    // Credits granted on redemption
    credits: integer("credits").notNull(),
    // Maximum number of times this coupon can be redeemed (null = unlimited)
    maxUses: integer("max_uses"),
    usedCount: integer("used_count").notNull().default(0),
    expiresAt: timestamp("expires_at"), // null = never expires
    // Admin user who created the coupon; null once that account is deleted (the audit log keeps it)
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => ({
    codeIdx: index("coupon_code_idx").on(table.code),
  })
);

/**
 * Coupon Redemptions — tracks which user redeemed which coupon.
 */
export const couponRedemption = pgTable(
  "coupon_redemption",
  {
    id: text("id").primaryKey(),
    couponId: text("coupon_id")
      .notNull()
      .references(() => coupon.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    redeemedAt: timestamp("redeemed_at").notNull().defaultNow(),
  },
  (table) => ({
    couponUserIdx: index("coupon_redemption_coupon_user_idx").on(table.couponId, table.userId),
    userIdx: index("coupon_redemption_user_idx").on(table.userId),
  })
);
