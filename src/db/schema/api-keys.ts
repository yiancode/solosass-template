import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth";

/**
 * API Keys — users can generate keys to access AI APIs from external tools.
 * The full key is only returned at creation; stored value is a SHA-256 hash.
 */
export const apiKey = pgTable(
  "api_key",
  {
    id: text("id").primaryKey(),
    // SHA-256 hash of the actual key (never stored in plaintext)
    keyHash: text("key_hash").notNull().unique(),
    // First 8 chars of the key shown in UI for identification (e.g. "sk-abc123")
    keyPrefix: text("key_prefix").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull().default("My API Key"),
    lastUsedAt: timestamp("last_used_at"),
    expiresAt: timestamp("expires_at"), // null = never expires
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => ({
    userIdIdx: index("api_key_user_id_idx").on(table.userId),
    keyHashIdx: index("api_key_hash_idx").on(table.keyHash),
  })
);
