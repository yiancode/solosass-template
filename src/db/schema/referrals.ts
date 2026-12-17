import { index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth";

/**
 * Referral codes — one shareable code per user with denormalized funnel counters.
 */
export const referralCode = pgTable("referral_code", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  code: text("code").notNull().unique(),
  clicks: integer("clicks").notNull().default(0),
  signups: integer("signups").notNull().default(0),
  conversions: integer("conversions").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/**
 * Referral events — one row per referred user, moving pending → rewarded → converted.
 */
export const referralEvent = pgTable(
  "referral_event",
  {
    id: text("id").primaryKey(),
    referrerId: text("referrer_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    // Unique: a user can only ever be referred once
    referredUserId: text("referred_user_id")
      .notNull()
      .unique()
      .references(() => user.id, { onDelete: "cascade" }),
    status: text("status")
      .$type<"pending" | "rewarded" | "converted">()
      .notNull()
      .default("pending"),
    // Total credits granted to the referrer for this user
    rewardCredits: integer("reward_credits").notNull().default(0),
    // Commission owed to the referrer, in cents (payout happens outside the app)
    commissionCents: integer("commission_cents").notNull().default(0),
    convertedAt: timestamp("converted_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => ({
    referrerIdx: index("referral_event_referrer_idx").on(table.referrerId, table.createdAt),
  })
);
