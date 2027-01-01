import { eq, inArray } from "drizzle-orm";
import { nanoid } from "nanoid";
import { NextResponse } from "next/server";
import { siteConfig } from "@/config/site.config";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import { creditTransaction } from "@/db/schema/credits";
import { subscription } from "@/db/schema/subscriptions";
import { webhookLog } from "@/db/schema/webhooks";
import { addCredits, grantCreditsInTransaction, revokeCredits } from "@/lib/ai/credits";
import { recordAuditEvent } from "@/lib/audit";
import { createNotification } from "@/lib/notifications";
import { sendPurchaseSuccessEmail } from "@/mail";
import { reconcileCreemPurchase } from "./creem-purchases";
import { findUserIdByCustomer, saveCustomerId } from "./customers";
import { PaymentConfigError } from "./http";
import { getPaymentProvider } from "./index";
import {
  grantProPass,
  type ProPassLike,
  proPassCreditExpiryDays,
  proPassCreditReference,
  resolveProPassFromMetadata,
  revokeProPass,
} from "./pro-pass";
import type { PaymentProviderName } from "./provider-names";
import {
  buildReversalReferenceId,
  calculateReversalCredits,
  collectReversalPaymentIds,
} from "./reversal";
import { syncSubscription, trackConversion } from "./sync-subscription";
import type { ProviderWebhookEvent } from "./types";
import {
  markWebhookEventFailed,
  markWebhookEventProcessed,
  startWebhookEvent,
} from "./webhook-events";
import { resolveCreditPackFromMetadata } from "./webhook-guards";

/**
 * Receive a webhook from any gateway: verify, deduplicate, apply, log.
 */
export async function handlePaymentWebhook(
  provider: PaymentProviderName,
  request: Request
): Promise<NextResponse> {
  const body = await request.text();

  let event: ProviderWebhookEvent;
  try {
    event = getPaymentProvider(provider).parseWebhookEvent(body, request.headers);
  } catch (error) {
    console.error(`[${provider} webhook] Rejected`);
    return error instanceof PaymentConfigError
      ? NextResponse.json({ error: "Webhook is not configured" }, { status: 500 })
      : NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const started = await startWebhookEvent(provider, event.id, event.type);
  if (started.state === "in_progress") {
    // Not a success: if the other attempt crashes, the gateway has to deliver this again.
    return NextResponse.json({ error: "Event is already being processed" }, { status: 409 });
  }
  if (started.state !== "started") {
    await writeLog(provider, event, "skipped");
    return NextResponse.json({ received: true, duplicate: true });
  }

  try {
    const handled = await applyEvent(provider, event);
    if (!(await markWebhookEventProcessed(started))) {
      return NextResponse.json({ error: "Event was reclaimed" }, { status: 409 });
    }
    await writeLog(provider, event, handled ? "success" : "skipped");
    return NextResponse.json({ received: true });
  } catch {
    console.error(`[${provider} webhook] Failed to process`, started.id);
    await markWebhookEventFailed(started);
    await writeLog(provider, event, "failed");
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}

async function applyEvent(
  provider: PaymentProviderName,
  event: ProviderWebhookEvent
): Promise<boolean> {
  let handled = false;
  if (event.purchase) {
    handled = await fulfillPurchase(provider, event, event.purchase);
  }
  if (event.subscriptionId) {
    const result = await syncSubscription(provider, event.subscriptionId, {
      periodPaid: event.periodPaid,
      metadata: event.metadata,
      amountCents: event.amountCents,
      currency: event.currency,
    });
    handled = result === "synced" || handled;
  }
  if (event.reversal) {
    handled = (await handleReversal(provider, event, event.reversal)) || handled;
  }
  return handled;
}

async function handleReversal(
  provider: PaymentProviderName,
  event: ProviderWebhookEvent,
  reversal: NonNullable<ProviderWebhookEvent["reversal"]>
): Promise<boolean> {
  if (provider === "creem" && !event.subscriptionId) {
    await reconcileCreemPurchase({ reversal });
    return true;
  }

  let userId = event.metadata?.userId;
  let grantedCredits =
    resolveCreditPackFromMetadata(event.metadata, siteConfig)?.credits ??
    resolveProPassFromMetadata(event.metadata, siteConfig)?.credits ??
    0;
  const paymentIds = collectReversalPaymentIds(reversal);
  // A refunded or disputed pass ends right away; a no-op for any other payment.
  for (const paymentId of paymentIds) {
    await revokeProPass(provider, paymentId);
  }
  const grantRefs = paymentIds.map((id) => `${provider}:checkout:${id}:credits`);
  const grantRows = grantRefs.length
    ? await db
        .select({
          userId: creditTransaction.userId,
          amount: creditTransaction.amount,
          batchId: creditTransaction.batchId,
        })
        .from(creditTransaction)
        .where(inArray(creditTransaction.referenceId, grantRefs))
    : [];
  if (grantRows.length > 0) {
    userId = userId ?? grantRows[0]?.userId;
    if (!grantedCredits) {
      grantedCredits = grantRows.reduce((sum, row) => sum + Math.max(0, row.amount), 0);
    }
  }
  const grantBatchIds = grantRows.flatMap((row) => (row.batchId ? [row.batchId] : []));
  let creditsRevoked = 0;
  let alreadyProcessed = false;
  if (userId && grantedCredits > 0) {
    const result = await revokeCredits(
      userId,
      calculateReversalCredits(grantedCredits, reversal),
      `${reversal.kind} processed`,
      {
        referenceId: buildReversalReferenceId(provider, reversal),
        type: "refund",
        ...(grantBatchIds.length > 0 ? { batchIds: grantBatchIds } : {}),
      }
    );
    creditsRevoked = result.revoked;
    alreadyProcessed = result.alreadyProcessed;
  }
  if (reversal.kind === "dispute" && event.subscriptionId) {
    await db
      .update(subscription)
      .set({ status: "past_due", updatedAt: new Date() })
      .where(eq(subscription.providerId, event.subscriptionId));
  }
  recordAuditEvent({
    action: reversal.kind === "refund" ? "billing.refund_processed" : "billing.dispute_created",
    actorId: userId ?? null,
    targetType: "payment",
    targetId: reversal.reversalId,
    metadata: {
      provider,
      kind: reversal.kind,
      reversalId: reversal.reversalId,
      paymentId: reversal.paymentId,
      subscriptionId: event.subscriptionId,
      creditsRevoked,
      alreadyProcessed,
    },
  });
  return true;
}

async function grantPurchase(
  provider: PaymentProviderName,
  event: ProviderWebhookEvent,
  purchase: NonNullable<ProviderWebhookEvent["purchase"]>,
  userId: string,
  product: ProPassLike | { credits: number; expiryDays?: number }
) {
  const grant = async (tx?: Parameters<typeof grantCreditsInTransaction>[0]) => {
    const pass = "interval" in product ? product : null;
    const activation = pass
      ? await grantProPass(
          {
            provider,
            paymentId: purchase.paymentId,
            userId,
            interval: pass.interval,
            organizationId: event.metadata?.organizationId ?? null,
          },
          tx
        )
      : null;
    const args = [
      userId,
      product.credits,
      pass ? "subscription_grant" : "purchase",
      pass ? `Pro pass credits: ${pass.days} days` : `Purchased ${product.credits} credits`,
      {
        expiryDays:
          "interval" in product ? proPassCreditExpiryDays(product.interval) : product.expiryDays,
        referenceId: proPassCreditReference(provider, purchase.paymentId),
      },
    ] as const;
    const added = tx ? await grantCreditsInTransaction(tx, ...args) : await addCredits(...args);
    return { activation, added };
  };
  return provider === "creem"
    ? reconcileCreemPurchase({
        purchase,
        amountCents: event.amountCents,
        currency: event.currency,
        grant,
      })
    : grant();
}

/**
 * Activate or extend a one-time Pro pass and grant its credits.
 * Safe to repeat: the pass row is keyed by checkout, and the credit grant by payment.
 */
async function fulfillProPass(
  provider: PaymentProviderName,
  event: ProviderWebhookEvent,
  purchase: NonNullable<ProviderWebhookEvent["purchase"]>,
  pass: ProPassLike
): Promise<boolean> {
  let userId = event.metadata?.userId;
  if (userId) {
    const [row] = await db.select({ id: user.id }).from(user).where(eq(user.id, userId));
    if (!row) userId = undefined;
  }
  if (!userId && event.customerId) {
    userId = (await findUserIdByCustomer(provider, event.customerId)) ?? undefined;
  }
  if (!userId) return false;

  const [buyer] = await db.select().from(user).where(eq(user.id, userId));
  if (!buyer) return false;

  if (event.customerId) await saveCustomerId(provider, userId, event.customerId);

  const result = await grantPurchase(provider, event, purchase, userId, pass);
  if (!result?.activation) return true;
  const {
    added,
    activation: { created, period },
  } = result;
  if (!created && !added) return true;

  if (added) {
    await trackConversion(userId, {
      listPriceCents: Math.round(pass.price * 100),
      paidCents: event.amountCents,
      currency: event.currency,
    });
  }

  recordAuditEvent({
    action: "billing.pro_pass_purchased",
    actorId: userId,
    targetType: "payment",
    targetId: purchase.paymentId,
    metadata: {
      provider,
      interval: pass.interval,
      days: pass.days,
      credits: pass.credits,
      periodStart: period.start.toISOString(),
      periodEnd: period.end.toISOString(),
      amountCents: event.amountCents,
    },
  });

  if (!created) return true;

  const amount = formatAmount(event.amountCents, event.currency);
  await sendPurchaseSuccessEmail(
    buyer.email,
    buyer.name || "there",
    `Pro Pass (${pass.days} days)`,
    pass.credits,
    amount,
    "one-time"
  );
  await createNotification(
    userId,
    "payment_success",
    "Purchase successful",
    `Your Pro pass is active until ${period.end.toISOString().slice(0, 10)}. ${pass.credits} credits have been added to your account.`,
    { credits: pass.credits, amount }
  );
  return true;
}

/** Grant the credits of a one-time pack. Safe to repeat: the grant is keyed by payment. */
async function fulfillPurchase(
  provider: PaymentProviderName,
  event: ProviderWebhookEvent,
  purchase: NonNullable<ProviderWebhookEvent["purchase"]>
): Promise<boolean> {
  const pass = resolveProPassFromMetadata(event.metadata, siteConfig);
  if (pass) return fulfillProPass(provider, event, purchase, pass);

  const pack = resolveCreditPackFromMetadata(event.metadata, siteConfig);
  const userId = event.metadata?.userId;
  if (!pack || !userId) return false;

  const [buyer] = await db.select().from(user).where(eq(user.id, userId));
  if (!buyer) return false;

  if (event.customerId) await saveCustomerId(provider, userId, event.customerId);

  const result = await grantPurchase(provider, event, purchase, userId, pack);
  if (!result?.added) return true;

  await trackConversion(userId, {
    listPriceCents: Math.round(pack.price * 100),
    paidCents: event.amountCents,
    currency: event.currency,
  });

  recordAuditEvent({
    action: "billing.credits_purchased",
    actorId: userId,
    targetType: "payment",
    targetId: purchase.paymentId,
    metadata: { provider, credits: pack.credits, amountCents: event.amountCents },
  });

  const amount = formatAmount(event.amountCents, event.currency);
  await sendPurchaseSuccessEmail(
    buyer.email,
    buyer.name || "there",
    `${pack.credits} Credits Pack`,
    pack.credits,
    amount,
    "one-time"
  );
  await createNotification(
    userId,
    "payment_success",
    "Purchase successful",
    `${pack.credits} credits have been added to your account.`,
    { credits: pack.credits, amount }
  );
  return true;
}

function formatAmount(amountCents?: number | null, currency?: string | null): string {
  if (amountCents === null || amountCents === undefined) return "";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: (currency ?? "usd").toUpperCase(),
  }).format(amountCents / 100);
}

async function writeLog(
  provider: PaymentProviderName,
  event: ProviderWebhookEvent,
  status: "success" | "failed" | "skipped"
): Promise<void> {
  try {
    await db.insert(webhookLog).values({
      id: nanoid(),
      provider,
      eventType: event.type,
      eventId: event.id,
      status,
      // Do not persist raw gateway payloads or errors containing customer data.
      payload: JSON.stringify({
        amountCents: event.amountCents,
        currency: event.currency,
        kind: event.reversal?.kind,
      }),
      error: status === "failed" ? "Processing failed" : null,
    });
  } catch (logError) {
    console.error(`[${provider} webhook] Failed to write log:`, logError);
  }
}
