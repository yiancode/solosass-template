import { index, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Audit log — append-only record of security and billing relevant actions.
 * Deliberately has no foreign keys so history survives user and workspace deletion.
 */
export const auditLog = pgTable(
  "audit_log",
  {
    id: text("id").primaryKey(),
    actorId: text("actor_id"), // null = system (webhook, cron)
    organizationId: text("organization_id"),
    action: text("action").notNull(), // e.g. "org.member_removed"
    targetType: text("target_type"),
    targetId: text("target_id"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    ipAddress: text("ip_address"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => ({
    createdAtIdx: index("audit_log_created_at_idx").on(table.createdAt),
    actorIdx: index("audit_log_actor_idx").on(table.actorId, table.createdAt),
    organizationIdx: index("audit_log_organization_idx").on(table.organizationId, table.createdAt),
  })
);
