import { index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { organization } from "./organizations";

// Current balance snapshot per user
export const creditAccount = pgTable(
  "credit_account",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .unique()
      .references(() => user.id, { onDelete: "cascade" }),
    // Optional workspace this wallet is attributed to. Balances are still owned and spent per user;
    // this column is the hook for building a shared workspace pool on top.
    organizationId: text("organization_id").references(() => organization.id, {
      onDelete: "set null",
    }),
    balance: integer("balance").notNull().default(0),
    lifetimeEarned: integer("lifetime_earned").notNull().default(0),
    lifetimeSpent: integer("lifetime_spent").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => ({
    userIdIdx: index("credit_account_user_id_idx").on(table.userId),
    organizationIdIdx: index("credit_account_organization_id_idx").on(table.organizationId),
  })
);

// Credit batches for FIFO deduction
export const creditBatch = pgTable(
  "credit_batch",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    originalAmount: integer("original_amount").notNull(),
    remaining: integer("remaining").notNull(),
    source: text("source")
      .$type<
        | "purchase"
        | "subscription_grant"
        | "register_gift"
        | "admin_adjust"
        | "refund"
        | "referral_bonus"
      >()
      .notNull(),
    expiresAt: timestamp("expires_at"), // null = never expires
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => ({
    // FIFO consumption index
    fifoIdx: index("credit_batch_fifo_idx").on(table.userId, table.expiresAt),
    userIdIdx: index("credit_batch_user_id_idx").on(table.userId),
  })
);

// All credit movements
export const creditTransaction = pgTable(
  "credit_transaction",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    type: text("type")
      .$type<
        | "purchase"
        | "subscription_grant"
        | "ai_usage"
        | "refund"
        | "admin_adjust"
        | "expiry"
        | "register_gift"
        | "referral_bonus"
      >()
      .notNull(),
    amount: integer("amount").notNull(), // positive = credit, negative = debit
    balance: integer("balance").notNull(), // balance snapshot after transaction
    batchId: text("batch_id").references(() => creditBatch.id),
    referenceId: text("reference_id").unique(),
    description: text("description"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => ({
    userIdIdx: index("credit_transaction_user_id_idx").on(table.userId),
    typeIdx: index("credit_transaction_type_idx").on(table.type),
    createdAtIdx: index("credit_transaction_created_at_idx").on(table.userId, table.createdAt),
  })
);
