import { and, eq, gt, lte, notLike } from "drizzle-orm";
import { NextResponse } from "next/server";
import { siteConfig } from "@/config/site.config";
import { db } from "@/db";
import { subscription } from "@/db/schema/subscriptions";
import { addCredits } from "@/lib/ai/credits";
import { expireProPasses, PRO_PASS_PREFIX } from "@/lib/payment/pro-pass";
import {
  monthsIntoPeriod,
  SUBSCRIPTION_CREDIT_EXPIRY_DAYS,
  subscriptionCreditReference,
} from "@/lib/payment/subscription-credits";
import { syncSubscription } from "@/lib/payment/sync-subscription";

/** Gateways need a few hours to collect a renewal; a webhook later than this was missed. */
const RENEWAL_GRACE_MS = 24 * 60 * 60 * 1000;

/**
 * Daily subscription credits job.
 *
 * 1. Re-syncs subscriptions whose renewal webhook never arrived.
 * 2. Grants the monthly credits of yearly plans, which are only billed once a year.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const now = new Date();
    let failed = 0;

    // Passes never renew at the gateway; just end the ones that ran out.
    const expiredPasses = await expireProPasses(now);
    const notPass = notLike(subscription.providerId, `${PRO_PASS_PREFIX}%`);

    const overdue = await db
      .select({ provider: subscription.provider, providerId: subscription.providerId })
      .from(subscription)
      .where(
        and(
          eq(subscription.status, "active"),
          notPass,
          lte(subscription.currentPeriodEnd, new Date(now.getTime() - RENEWAL_GRACE_MS))
        )
      );
    for (const sub of overdue) {
      try {
        // Still active a day after the period ended means the renewal was collected.
        await syncSubscription(sub.provider, sub.providerId, { periodPaid: true });
      } catch (error) {
        failed++;
        console.error(`[Cron] Failed to sync ${sub.provider} ${sub.providerId}:`, error);
      }
    }

    const yearly = await db
      .select()
      .from(subscription)
      .where(
        and(
          eq(subscription.status, "active"),
          eq(subscription.interval, "yearly"),
          notPass,
          gt(subscription.currentPeriodEnd, now)
        )
      );
    let granted = 0;
    for (const sub of yearly) {
      const plan = siteConfig.plans.find((p) => p.key === sub.planId);
      const month = sub.currentPeriodStart ? monthsIntoPeriod(sub.currentPeriodStart, now) : 0;
      if (!plan || plan.credits <= 0 || month === 0) continue;

      const added = await addCredits(
        sub.userId,
        plan.credits,
        "subscription_grant",
        `Subscription credits: ${plan.name} plan`,
        {
          expiryDays: SUBSCRIPTION_CREDIT_EXPIRY_DAYS,
          referenceId: subscriptionCreditReference(
            sub.provider,
            sub.providerId,
            sub.currentPeriodStart,
            sub.currentPeriodEnd,
            month
          ),
        }
      );
      if (added) granted++;
    }

    return NextResponse.json({
      success: failed === 0,
      expiredPasses,
      resynced: overdue.length - failed,
      failed,
      creditsGranted: granted,
      timestamp: now.toISOString(),
    });
  } catch (error) {
    console.error("[Cron] Subscription credits error:", error);
    return NextResponse.json({ error: "Cron job failed" }, { status: 500 });
  }
}
