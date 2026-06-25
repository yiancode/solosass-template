import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { type NextRequest, NextResponse } from "next/server";
import { siteConfig } from "@/config/site.config";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import { subscription } from "@/db/schema/subscriptions";
import { webhookLog } from "@/db/schema/webhooks";
import { addCredits } from "@/lib/ai/credits";
import { createNotification } from "@/lib/notifications";
import { CreemProvider } from "@/lib/payment/creem";
import { subscriptionCreditReference } from "@/lib/payment/subscription-credits";
import {
  markWebhookEventFailed,
  markWebhookEventProcessed,
  resolveCreemEventId,
  startWebhookEvent,
} from "@/lib/payment/webhook-events";
import { sendPurchaseSuccessEmail, sendSubscriptionCancelledEmail } from "@/mail";

export async function POST(request: NextRequest) {
  const body = await request.text();
  const signature = request.headers.get("creem-signature") || "";

  let event: { type: string; data: Record<string, unknown> };
  try {
    const provider = new CreemProvider();
    event = provider.constructWebhookEvent(body, signature) as typeof event;
  } catch (err) {
    console.error("[Creem Webhook] Verification failed:", err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const eventId = resolveCreemEventId(event, body);
  const webhookProcessing = await startWebhookEvent("creem", eventId, event.type);
  if (!webhookProcessing.shouldProcess) {
    return NextResponse.json({ received: true, duplicate: true });
  }

  try {
    const { type, data } = event;

    switch (type) {
      case "checkout.completed": {
        const { customer_id, metadata, mode } = data as Record<string, unknown>;
        const { userId, planKey } = (metadata as Record<string, string>) || {};

        // Store Creem customer ID on the user
        if (userId && customer_id) {
          await db
            .update(user)
            .set({ creemCustomerId: customer_id as string })
            .where(eq(user.id, userId as string));
        }

        if (mode === "payment" && planKey) {
          const pack = siteConfig.creditPacks.find((p) => p.key === planKey);
          if (pack && userId) {
            const creditsAdded = await addCredits(
              userId as string,
              pack.credits,
              "purchase",
              `Purchased ${pack.credits} credits via Creem`,
              {
                expiryDays: pack.expiryDays,
                referenceId: `creem:checkout:${eventId}:credits`,
              }
            );
            if (!creditsAdded) break;

            // Send purchase success email
            const [userRecord] = await db
              .select()
              .from(user)
              .where(eq(user.id, userId as string));
            if (userRecord) {
              await sendPurchaseSuccessEmail(
                userRecord.email,
                userRecord.name || "there",
                `${pack.credits} Credits Pack`,
                pack.credits,
                `$${pack.price.toFixed(2)}`,
                "one-time"
              );
              await createNotification(
                userId as string,
                "payment_success",
                "Purchase successful",
                `${pack.credits} credits have been added to your account.`,
                { credits: pack.credits }
              );
            }
          }
        }
        break;
      }

      case "subscription.active": {
        const { subscription_id, customer_id, metadata, current_period_end, current_period_start } =
          data as Record<string, unknown>;
        const { userId, planKey, interval } = (metadata as Record<string, string>) || {};

        if (!userId) break;
        if (!subscription_id) break;

        // Store Creem customer ID on the user
        if (customer_id) {
          await db
            .update(user)
            .set({ creemCustomerId: customer_id as string })
            .where(eq(user.id, userId as string));
        }

        const periodStart = new Date((current_period_start as number) * 1000);
        const periodEnd = new Date((current_period_end as number) * 1000);

        await db
          .insert(subscription)
          .values({
            id: nanoid(),
            userId: userId as string,
            provider: "creem",
            providerId: subscription_id as string,
            planId: planKey as string,
            status: "active",
            interval: (interval as "monthly" | "yearly") || "monthly",
            currentPeriodStart: periodStart,
            currentPeriodEnd: periodEnd,
            cancelAtPeriodEnd: false,
          })
          .onConflictDoUpdate({
            target: subscription.providerId,
            set: {
              status: "active",
              currentPeriodStart: periodStart,
              currentPeriodEnd: periodEnd,
              updatedAt: new Date(),
            },
          });

        // Grant subscription credits
        const plan = siteConfig.plans.find((p) => p.key === planKey);
        if (plan?.credits) {
          await addCredits(
            userId as string,
            plan.credits,
            "subscription_grant",
            `Subscription credits: ${plan.name} plan (Creem)`,
            {
              expiryDays: 35,
              referenceId: subscriptionCreditReference(
                "creem",
                subscription_id as string,
                periodStart,
                periodEnd
              ),
            }
          );
        }
        break;
      }

      case "subscription.canceled": {
        const { subscription_id } = data as Record<string, unknown>;

        // Fetch before cancel for email
        const [sub] = await db
          .select()
          .from(subscription)
          .where(eq(subscription.providerId, subscription_id as string));

        await db
          .update(subscription)
          .set({ status: "canceled", canceledAt: new Date(), updatedAt: new Date() })
          .where(eq(subscription.providerId, subscription_id as string));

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
        break;
      }
    }

    await markWebhookEventProcessed(webhookProcessing.id);
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("[Creem Webhook] Error:", error);
    await markWebhookEventFailed(webhookProcessing.id, error);
    // Log failure
    try {
      await db.insert(webhookLog).values({
        id: nanoid(),
        provider: "creem",
        eventType: event?.type ?? "unknown",
        eventId,
        status: "failed",
        payload: body.length > 8000 ? `${body.slice(0, 8000)}...` : body,
        error: error instanceof Error ? error.message : String(error),
      });
    } catch (logError) {
      console.error("[Creem Webhook] Failed to write failure log:", logError);
    }
    return NextResponse.json({ error: "Processing failed" }, { status: 500 });
  }
}
