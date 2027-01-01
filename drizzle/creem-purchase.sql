-- Existing installs can apply this before upgrading the webhook handler, or use pnpm db:push.
CREATE TABLE IF NOT EXISTS "creem_purchase" (
  "id" text PRIMARY KEY,
  "user_id" text REFERENCES "user"("id") ON DELETE SET NULL,
  "checkout_id" text CONSTRAINT "creem_purchase_checkout_id_unique" UNIQUE,
  "order_id" text CONSTRAINT "creem_purchase_order_id_unique" UNIQUE,
  "transaction_id" text CONSTRAINT "creem_purchase_transaction_id_unique" UNIQUE,
  "status" text NOT NULL,
  "amount_cents" integer,
  "currency" text,
  "paid_at" timestamp,
  "refunded_amount_cents" integer NOT NULL DEFAULT 0,
  "pending_reversals" jsonb NOT NULL DEFAULT '[]'::jsonb
);
