import { eq, inArray, or, sql } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db } from "@/db";
import { creditTransaction } from "@/db/schema/credits";
import { creemPurchase } from "@/db/schema/creem-purchases";
import { revokeCredits } from "@/lib/ai/credits";
import { type AuditEvent, recordAuditEvent } from "@/lib/audit";
import { proPassCreditReference, revokeProPass } from "./pro-pass";
import { buildReversalReferenceId, calculateReversalCredits } from "./reversal";
import type { ProviderWebhookEvent } from "./types";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Purchase = typeof creemPurchase.$inferSelect;
type Identifiers = Pick<Purchase, "checkoutId" | "orderId" | "transactionId">;
type Reversal = NonNullable<ProviderWebhookEvent["reversal"]>;

type Checkout<T> = {
  purchase: NonNullable<ProviderWebhookEvent["purchase"]>;
  amountCents?: number | null;
  currency?: string | null;
  grant: (tx: Transaction) => Promise<T>;
};

async function matchPurchase(tx: Transaction, ids: Identifiers) {
  // Different deliveries can share just one identifier. Lock all supplied keys in
  // stable order, including keys for which no row exists yet.
  const keys = Object.entries(ids)
    .filter(([, value]) => value)
    .map(([key, value]) => `creem:${key}:${value}`)
    .sort();
  if (!keys.length) throw new Error("Missing Creem purchase identifiers");
  for (const key of keys) {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${key}))`);
  }

  const matches = await tx
    .select()
    .from(creemPurchase)
    .where(
      or(
        ids.checkoutId ? eq(creemPurchase.checkoutId, ids.checkoutId) : undefined,
        ids.orderId ? eq(creemPurchase.orderId, ids.orderId) : undefined,
        ids.transactionId ? eq(creemPurchase.transactionId, ids.transactionId) : undefined
      )
    )
    .orderBy(creemPurchase.id)
    .for("update");

  // On a resend the stored identifiers win. A conflicting order on the new
  // payload must not link another buyer's pending refund to this checkout.
  const existing = matches.find((row) => ids.checkoutId && row.checkoutId === ids.checkoutId);
  const rows = existing
    ? matches.filter(
        (row) =>
          (!existing.orderId || !row.orderId || existing.orderId === row.orderId) &&
          (!existing.transactionId ||
            !row.transactionId ||
            existing.transactionId === row.transactionId)
      )
    : matches;
  if (ids.checkoutId && rows.some((row) => row.checkoutId && row.checkoutId !== ids.checkoutId)) {
    throw new Error("Conflicting Creem checkout identifiers");
  }
  // Separate checkout-only and order-only refunds may be linked for the first time here.
  const paid = rows.filter((row) => row.status !== "refund_pending");
  if (paid.length > 1) throw new Error("Conflicting Creem purchases");
  const current = paid[0] ?? rows[0];
  const duplicates = rows.filter((row) => row !== current);
  if (duplicates.length) {
    await tx.delete(creemPurchase).where(
      inArray(
        creemPurchase.id,
        duplicates.map((row) => row.id)
      )
    );
  }
  function identifier(key: keyof Identifiers) {
    return current?.[key] ?? ids[key] ?? duplicates.find((row) => row[key])?.[key] ?? null;
  }
  const identifiers = {
    checkoutId: identifier("checkoutId"),
    orderId: identifier("orderId"),
    transactionId: identifier("transactionId"),
  };
  return { current, identifiers, pending: rows.flatMap((row) => row.pendingReversals) };
}

async function findGrant(tx: Transaction, checkoutId: string | null) {
  if (!checkoutId) return;
  const [grant] = await tx
    .select()
    .from(creditTransaction)
    .where(eq(creditTransaction.referenceId, proPassCreditReference("creem", checkoutId)));
  return grant;
}

/** Commit the purchase, pass, credit grant and any pending clawbacks together. */
export async function reconcileCreemPurchase<T>(input: Checkout<T> | { reversal: Reversal }) {
  const checkout = "purchase" in input ? input : undefined;
  const reversal = "reversal" in input ? input.reversal : undefined;
  const audits: AuditEvent[] = [];
  const result = await db.transaction(async (tx) => {
    const { current, identifiers, pending } = await matchPurchase(tx, {
      // A reversal's legacy paymentId can be an order id. Only use typed identifiers here.
      checkoutId: checkout?.purchase.paymentId ?? reversal?.checkoutId ?? null,
      orderId: checkout?.purchase.orderId ?? reversal?.orderId ?? null,
      transactionId: checkout?.purchase.transactionId ?? reversal?.transactionId ?? null,
    });
    const { checkoutId } = identifiers;
    if (reversal) {
      const { kind, reversalId, amountCents, totalPaidCents } = reversal;
      pending.push({ kind, reversalId, amountCents, totalPaidCents });
    }
    const unique = new Map(pending.map((item) => [buildReversalReferenceId("creem", item), item]));
    const recorded = current && current.status !== "refund_pending";
    if (recorded && !unique.size) {
      const missing: Partial<Identifiers> = {};
      if (!current.checkoutId && checkoutId) missing.checkoutId = checkoutId;
      if (!current.orderId && identifiers.orderId) missing.orderId = identifiers.orderId;
      if (!current.transactionId && identifiers.transactionId)
        missing.transactionId = identifiers.transactionId;
      if (Object.keys(missing).length) {
        await tx.update(creemPurchase).set(missing).where(eq(creemPurchase.id, current.id));
      }
      return;
    }

    // Check the existing credit ledger as well, for checkouts preceding this table.
    let grant = await findGrant(tx, checkoutId);
    let granted: T | undefined;
    if (checkout && !recorded && !grant) {
      granted = await checkout.grant(tx);
      grant = await findGrant(tx, checkoutId);
      if (!grant) throw new Error("Missing Creem credit grant");
    }

    const id = current?.id ?? nanoid();
    if (!grant || !checkoutId) {
      if (recorded) return; // The purchaser account and its credits may have been deleted.
      const values = { ...identifiers, pendingReversals: [...unique.values()] };
      if (current) {
        await tx.update(creemPurchase).set(values).where(eq(creemPurchase.id, id));
      } else {
        await tx.insert(creemPurchase).values({ id, ...values, status: "refund_pending" });
      }
      return;
    }

    const amountCents = recorded
      ? current.amountCents
      : (checkout?.amountCents ?? reversal?.totalPaidCents ?? null);
    let refunded = current?.refundedAmountCents ?? 0;
    let status: Purchase["status"] = recorded ? current.status : "paid";
    if (unique.size) await revokeProPass("creem", checkoutId, new Date(), tx);
    for (const [referenceId, item] of unique) {
      const total = amountCents ?? item.totalPaidCents;
      const amount = item.amountCents && item.amountCents > 0 ? item.amountCents : (total ?? 0);
      const next = total ? Math.min(total, refunded + amount) : refunded + amount;
      const full = status === "refunded" || !total || next >= total;
      const credits = full
        ? grant.amount
        : calculateReversalCredits(grant.amount, { ...item, totalPaidCents: total });
      const { revoked, alreadyProcessed } = await revokeCredits(
        grant.userId,
        credits,
        `${item.kind} processed`,
        {
          referenceId,
          recordZero: true,
          batchIds: grant.batchId ? [grant.batchId] : [],
        },
        tx
      );
      if (alreadyProcessed) continue;
      refunded = next;
      status = full ? "refunded" : "partially_refunded";
      audits.push({
        action: item.kind === "refund" ? "billing.refund_processed" : "billing.dispute_created",
        actorId: grant.userId,
        targetType: "payment",
        targetId: item.reversalId,
        metadata: {
          provider: "creem",
          kind: item.kind,
          reversalId: item.reversalId,
          paymentId: checkoutId,
          creditsRevoked: revoked,
        },
      });
    }
    const values = {
      ...identifiers,
      status,
      refundedAmountCents: refunded,
      pendingReversals: [],
      ...(!recorded && {
        userId: grant.userId,
        amountCents,
        currency: checkout?.currency ?? reversal?.currency?.toUpperCase(),
        paidAt: grant.createdAt,
      }),
    };
    if (current) {
      await tx.update(creemPurchase).set(values).where(eq(creemPurchase.id, id));
    } else {
      await tx.insert(creemPurchase).values({ id, ...values });
    }
    // Do not send a purchase-success notification for an already reversed checkout.
    return status === "paid" ? granted : undefined;
  });
  for (const audit of audits) recordAuditEvent(audit);
  return result;
}
