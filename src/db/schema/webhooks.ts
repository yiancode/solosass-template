import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import type { PaymentProviderName } from "../../lib/payment/provider-names";

/**
 * Webhook Logs — audit trail for payment gateway webhook events.
 */
export const webhookLog = pgTable(
  "webhook_log",
  {
    id: text("id").primaryKey(),
    provider: text("provider").$type<PaymentProviderName>().notNull(),
    eventType: text("event_type").notNull(),
    // Provider-specific event ID for deduplication
    eventId: text("event_id").notNull(),
    status: text("status").$type<"success" | "failed" | "skipped">().notNull().default("success"),
    // Allowlisted event summary. Legacy rows can contain raw provider data.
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

export const webhookEvent = pgTable(
  "webhook_event",
  {
    id: text("id").primaryKey(),
    provider: text("provider").$type<PaymentProviderName>().notNull(),
    eventId: text("event_id").notNull(),
    eventType: text("event_type").notNull(),
    status: text("status").$type<"processing" | "processed" | "failed">().notNull(),
    error: text("error"),
    receivedAt: timestamp("received_at").notNull().defaultNow(),
    processedAt: timestamp("processed_at"),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => ({
    providerEventIdx: index("webhook_event_provider_event_idx").on(table.provider, table.eventId),
    statusIdx: index("webhook_event_status_idx").on(table.status),
  })
);
