import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { NextResponse } from "next/server";
import { siteConfig } from "@/config/site.config";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import { webhookLog } from "@/db/schema/webhooks";
import { addCredits } from "@/lib/ai/credits";
import { recordAuditEvent } from "@/lib/audit";
import { createNotification } from "@/lib/notifications";
import { sendPurchaseSuccessEmail } from "@/mail";
import { saveCustomerId } from "./customers";
import { PaymentConfigError } from "./http";
import { getPaymentProvider } from "./index";
import type { PaymentProviderName } from "./provider-names";
import { syncSubscription, trackConversion } from "./sync-subscription";
import type { ProviderWebhookEvent } from "./types";
import {
  markWebhookEventFailed,
  markWebhookEventProcessed,
  startWebhookEvent,
} from "./webhook-events";
import { resolveCreditPackFromMetadata } from "./webhook-guards";

const MAX_LOGGED_PAYLOAD = 8000;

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
    console.error(`[${provider} webhook] Rejected:`, error);
    return error instanceof PaymentConfigError
      ? NextResponse.json({ error: "Webhook is not configured" }, { status: 500 })
      : NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const started = await startWebhookEvent(provider, event.id, event.type);
  if (started.state === "in_progress") {
    // Not a success: if the other attempt crashes, the gateway has to deliver this again.
    return NextResponse.json({ error: "Event is already being processed" }, { status: 409 });
  }
  if (started.state === "done") {
    await writeLog(provider, event, body, "skipped");
    return NextResponse.json({ received: true, duplicate: true });
  }

  try {
    const handled = await applyEvent(provider, event);
    await markWebhookEventProcessed(started.id);
    await writeLog(provider, event, body, handled ? "success" : "skipped");
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error(`[${provider} webhook] Failed to process ${event.type}:`, error);
    await markWebhookEventFailed(started.id, error);
    await writeLog(provider, event, body, "failed", error);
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
  return handled;
}

/** Grant the credits of a one-time pack. Safe to repeat: the grant is keyed by payment. */
async function fulfillPurchase(
  provider: PaymentProviderName,
  event: ProviderWebhookEvent,
  purchase: NonNullable<ProviderWebhookEvent["purchase"]>
): Promise<boolean> {
  const pack = resolveCreditPackFromMetadata(event.metadata, siteConfig);
  const userId = event.metadata?.userId;
  if (!pack || !userId) return false;

  const [buyer] = await db.select().from(user).where(eq(user.id, userId));
  if (!buyer) return false;

  if (event.customerId) await saveCustomerId(provider, userId, event.customerId);

  const added = await addCredits(
    userId,
    pack.credits,
    "purchase",
    `Purchased ${pack.credits} credits`,
    {
      expiryDays: pack.expiryDays,
      referenceId: `${provider}:checkout:${purchase.paymentId}:credits`,
    }
  );
  if (!added) return true;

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
  body: string,
  status: "success" | "failed" | "skipped",
  error?: unknown
): Promise<void> {
  try {
    await db.insert(webhookLog).values({
      id: nanoid(),
      provider,
      eventType: event.type,
      eventId: event.id,
      status,
      payload: body.length > MAX_LOGGED_PAYLOAD ? `${body.slice(0, MAX_LOGGED_PAYLOAD)}...` : body,
      error: error === undefined ? null : error instanceof Error ? error.message : String(error),
    });
  } catch (logError) {
    console.error(`[${provider} webhook] Failed to write log:`, logError);
  }
}
