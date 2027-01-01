import { integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth";

export interface PendingReversal {
  kind: "refund" | "dispute";
  reversalId: string;
  amountCents?: number | null;
  totalPaidCents?: number | null;
}

// A reversal can identify only the order or transaction before we know the checkout or buyer.
export const creemPurchase = pgTable("creem_purchase", {
  id: text("id").primaryKey(),
  userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  checkoutId: text("checkout_id").unique(),
  orderId: text("order_id").unique(),
  transactionId: text("transaction_id").unique(),
  status: text("status")
    .$type<"refund_pending" | "paid" | "partially_refunded" | "refunded">()
    .notNull(),
  amountCents: integer("amount_cents"),
  currency: text("currency"),
  paidAt: timestamp("paid_at"),
  refundedAmountCents: integer("refunded_amount_cents").notNull().default(0),
  pendingReversals: jsonb("pending_reversals").$type<PendingReversal[]>().notNull().default([]),
});
