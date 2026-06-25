import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { type NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { siteConfig } from "@/config/site.config";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import { subscription } from "@/db/schema/subscriptions";
import { webhookLog } from "@/db/schema/webhooks";
import { addCredits } from "@/lib/ai/credits";
import { createNotification } from "@/lib/notifications";
import { StripeProvider } from "@/lib/payment/stripe";
import { subscriptionCreditReference } from "@/lib/payment/subscription-credits";
import {
  markWebhookEventFailed,
  markWebhookEventProcessed,
  startWebhookEvent,
} from "@/lib/payment/webhook-events";
import { resolveCreditPackFromMetadata } from "@/lib/payment/webhook-guards";
import { sendPurchaseSuccessEmail, sendSubscriptionCancelledEmail } from "@/mail";

// Disable body parsing to get raw body for signature verification
export const config = { api: { bodyParser: false } };

export async function POST(request: NextRequest) {
  const body = await request.text();
  const signature = request.headers.get("stripe-signature");

  if (!signature) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    const provider = new StripeProvider();
    event = provider.constructWebhookEvent(body, signature) as Stripe.Event;
  } catch (err) {
    console.error("[Stripe Webhook] Signature verification failed:", err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  let status: "success" | "failed" | "skipped" = "skipped";
  let errorMessage: string | undefined;

  const webhookProcessing = await startWebhookEvent("stripe", event.id, event.type);
  if (!webhookProcessing.shouldProcess) {
    try {
      await db.insert(webhookLog).values({
        id: nanoid(),
        provider: "stripe",
        eventType: event.type,
        eventId: event.id,
        status: "skipped",
        payload: body.length > 8000 ? `${body.slice(0, 8000)}...` : body,
        error: null,
      });
    } catch (logError) {
      console.error("[Stripe Webhook] Failed to write duplicate log:", logError);
    }
    return NextResponse.json({ received: true, duplicate: true });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
        await handleCheckoutComplete(event.data.object as Stripe.Checkout.Session);
        status = "success";
        break;

      case "customer.subscription.created":
      case "customer.subscription.updated":
        await handleSubscriptionUpdate(event.data.object as Stripe.Subscription);
        status = "success";
        break;

      case "customer.subscription.deleted":
        await handleSubscriptionDeleted(event.data.object as Stripe.Subscription);
        status = "success";
        break;

      case "invoice.payment_succeeded":
        await handleInvoicePaid(event.data.object as Stripe.Invoice);
        status = "success";
        break;

      default:
        // Ignore unhandled events
        status = "skipped";
        break;
    }

    await markWebhookEventProcessed(webhookProcessing.id);
    return NextResponse.json({ received: true });
  } catch (error) {
    status = "failed";
    errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`[Stripe Webhook] Error handling ${event.type}:`, error);
    await markWebhookEventFailed(webhookProcessing.id, error);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  } finally {
    // Log every stripe event to webhook_log table
    try {
      await db.insert(webhookLog).values({
        id: nanoid(),
        provider: "stripe",
        eventType: event.type,
        eventId: event.id,
        status,
        payload: body.length > 8000 ? `${body.slice(0, 8000)}...` : body,
        error: errorMessage ?? null,
      });
    } catch (logError) {
      console.error("[Stripe Webhook] Failed to write log:", logError);
    }
  }
}

async function handleCheckoutComplete(session: Stripe.Checkout.Session) {
  const { userId, planKey } = session.metadata || {};
  if (!userId) return;

  // Store stripe customer ID
  if (session.customer) {
    await db
      .update(user)
      .set({ stripeCustomerId: session.customer as string })
      .where(eq(user.id, userId));
  }

  // One-time credit purchase
  if (session.mode === "payment" && planKey) {
    const pack = resolveCreditPackFromMetadata(
      session.metadata as Record<string, string> | undefined,
      siteConfig
    );
    if (pack) {
      const creditsAdded = await addCredits(
        userId,
        pack.credits,
        "purchase",
        `Purchased ${pack.credits} credits`,
        {
          expiryDays: pack.expiryDays,
          referenceId: `stripe:checkout:${session.id}:credits`,
        }
      );

      if (!creditsAdded) return;

      // Send purchase success email
      const [userRecord] = await db.select().from(user).where(eq(user.id, userId));
      if (userRecord) {
        const amountTotal = session.amount_total
          ? `$${(session.amount_total / 100).toFixed(2)}`
          : "";
        await sendPurchaseSuccessEmail(
          userRecord.email,
          userRecord.name || "there",
          pack.credits > 0 ? `${pack.credits} Credits Pack` : (planKey ?? "Credits Pack"),
          pack.credits,
          amountTotal,
          "one-time"
        );
        // In-app notification
        await createNotification(
          userId,
          "payment_success",
          "Purchase successful",
          `${pack.credits} credits have been added to your account.`,
          { credits: pack.credits, amount: amountTotal }
        );
      }
    }
  }
}

async function handleSubscriptionUpdate(stripeSubscription: Stripe.Subscription) {
  const userId = stripeSubscription.metadata?.userId;
  if (!userId) return;

  const planId = stripeSubscription.metadata?.planKey || "pro";
  const _priceId = stripeSubscription.items.data[0]?.price?.id;

  // Determine interval from price
  const interval =
    stripeSubscription.items.data[0]?.price?.recurring?.interval === "year" ? "yearly" : "monthly";

  // Upsert subscription
  await db
    .insert(subscription)
    .values({
      id: nanoid(),
      userId,
      provider: "stripe",
      providerId: stripeSubscription.id,
      planId,
      status: stripeSubscription.status as
        | "active"
        | "canceled"
        | "past_due"
        | "trialing"
        | "incomplete",
      interval,
      currentPeriodStart: new Date(stripeSubscription.current_period_start * 1000),
      currentPeriodEnd: new Date(stripeSubscription.current_period_end * 1000),
      cancelAtPeriodEnd: stripeSubscription.cancel_at_period_end,
    })
    .onConflictDoUpdate({
      target: subscription.providerId,
      set: {
        status: stripeSubscription.status as
          | "active"
          | "canceled"
          | "past_due"
          | "trialing"
          | "incomplete",
        currentPeriodStart: new Date(stripeSubscription.current_period_start * 1000),
        currentPeriodEnd: new Date(stripeSubscription.current_period_end * 1000),
        cancelAtPeriodEnd: stripeSubscription.cancel_at_period_end,
        updatedAt: new Date(),
      },
    });
}

async function handleSubscriptionDeleted(stripeSubscription: Stripe.Subscription) {
  // Fetch subscription record before cancelling (to get userId + planId)
  const [sub] = await db
    .select()
    .from(subscription)
    .where(eq(subscription.providerId, stripeSubscription.id));

  await db
    .update(subscription)
    .set({
      status: "canceled",
      canceledAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(subscription.providerId, stripeSubscription.id));

  // Send cancellation email
  if (sub) {
    const [userRecord] = await db.select().from(user).where(eq(user.id, sub.userId));
    if (userRecord) {
      const plan = siteConfig.plans.find((p) => p.key === sub.planId);
      const accessUntil = sub.currentPeriodEnd ?? new Date();
      await sendSubscriptionCancelledEmail(
        userRecord.email,
        userRecord.name || "there",
        plan?.name ?? sub.planId,
        accessUntil
      );
    }
  }
}

async function handleInvoicePaid(invoice: Stripe.Invoice) {
  // Grant monthly subscription credits
  const subscriptionId = invoice.subscription as string;
  if (!subscriptionId) return;

  const [sub] = await db
    .select()
    .from(subscription)
    .where(eq(subscription.providerId, subscriptionId));

  if (!sub || sub.status !== "active") return;

  const plan = siteConfig.plans.find((p) => p.key === sub.planId);
  if (!plan || !plan.credits) return;

  await addCredits(
    sub.userId,
    plan.credits,
    "subscription_grant",
    `Subscription credits: ${plan.name} plan`,
    {
      expiryDays: 35,
      referenceId: subscriptionCreditReference(
        "stripe",
        sub.providerId,
        sub.currentPeriodStart,
        sub.currentPeriodEnd
      ),
    }
  );
}
