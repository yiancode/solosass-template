import { and, eq, lte } from "drizzle-orm";
import { NextResponse } from "next/server";
import { siteConfig } from "@/config/site.config";
import { db } from "@/db";
import { subscription } from "@/db/schema/subscriptions";
import { addCredits } from "@/lib/ai/credits";
import { subscriptionCreditReference } from "@/lib/payment/subscription-credits";

/**
 * Cron job: Grant monthly credits to active subscribers.
 * Should run daily — only grants if the subscription period has renewed.
 *
 * Vercel Cron: runs daily at 00:00 UTC
 */
export async function GET(request: Request) {
  // Verify cron secret
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const now = new Date();

    // Find active subscriptions whose current period has ended (needs renewal)
    const activeSubs = await db
      .select()
      .from(subscription)
      .where(and(eq(subscription.status, "active"), lte(subscription.currentPeriodEnd, now)));

    let granted = 0;

    for (const sub of activeSubs) {
      // Find the plan config
      const plan = siteConfig.plans.find((p) => p.key === sub.planId);
      if (!plan) continue;

      const creditsToGrant = plan.credits;
      if (creditsToGrant <= 0) continue;

      // Update subscription period (advance by 1 month/year)
      const newPeriodStart = sub.currentPeriodEnd || now;
      const newPeriodEnd = new Date(newPeriodStart);
      if (sub.interval === "yearly") {
        newPeriodEnd.setFullYear(newPeriodEnd.getFullYear() + 1);
      } else {
        newPeriodEnd.setMonth(newPeriodEnd.getMonth() + 1);
      }

      const creditsAdded = await addCredits(
        sub.userId,
        creditsToGrant,
        "subscription_grant",
        `Subscription credits: ${plan.name} plan`,
        {
          expiryDays: 35,
          referenceId: subscriptionCreditReference(
            sub.provider,
            sub.providerId,
            newPeriodStart,
            newPeriodEnd
          ),
        }
      );

      await db
        .update(subscription)
        .set({
          currentPeriodStart: newPeriodStart,
          currentPeriodEnd: newPeriodEnd,
          updatedAt: now,
        })
        .where(eq(subscription.id, sub.id));

      if (creditsAdded) granted++;
    }

    return NextResponse.json({
      success: true,
      processedSubscriptions: activeSubs.length,
      creditsGranted: granted,
      timestamp: now.toISOString(),
    });
  } catch (error) {
    console.error("[Cron] Subscription credits error:", error);
    return NextResponse.json({ error: "Cron job failed" }, { status: 500 });
  }
}
