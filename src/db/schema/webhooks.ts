import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Webhook Logs — audit trail for Stripe and Creem webhook events.
 */
export const webhookLog = pgTable(
  "webhook_log",
  {
    id: text("id").primaryKey(),
    provider: text("provider").$type<"stripe" | "creem">().notNull(),
    eventType: text("event_type").notNull(),
    // Provider-specific event ID for deduplication
    eventId: text("event_id").notNull(),
    status: text("status")
      .$type<"success" | "failed" | "skipped">()
      .notNull()
      .default("success"),
    // Raw request payload (JSON string, may be truncated)
    payload: text("payload"),
    // Error message if status === "failed"
    error: text("error"),
    processedAt: timestamp("processed_at").notNull().defaultNow(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => ({
    providerIdx: index("webhook_log_provider_idx").on(table.provider),
    statusIdx: index("webhook_log_status_idx").on(table.status),
    eventIdIdx: index("webhook_log_event_id_idx").on(table.eventId),
    createdAtIdx: index("webhook_log_created_at_idx").on(table.createdAt),
  })
);
