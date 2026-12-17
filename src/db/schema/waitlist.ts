import { index, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Waitlist — pre-launch lead capture.
 */
export const waitlistEntry = pgTable(
  "waitlist_entry",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull().unique(), // stored lowercase
    source: text("source"),
    locale: text("locale"),
    metadata: jsonb("metadata").$type<Record<string, string>>(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => ({
    createdAtIdx: index("waitlist_entry_created_at_idx").on(table.createdAt),
  })
);
