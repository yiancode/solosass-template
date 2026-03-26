import { boolean, index, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth";

/**
 * Notifications — in-app notification center for users.
 */
export const notification = pgTable(
  "notification",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    type: text("type")
      .$type<"payment_success" | "credit_added" | "credit_expiring" | "system">()
      .notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    isRead: boolean("is_read").notNull().default(false),
    // Optional structured data (e.g. { amount: 100, plan: "pro" })
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => ({
    userIdIdx: index("notification_user_id_idx").on(table.userId),
    userReadIdx: index("notification_user_read_idx").on(table.userId, table.isRead),
    createdAtIdx: index("notification_created_at_idx").on(table.userId, table.createdAt),
  })
);
