import { eq, inArray } from "drizzle-orm";
import { nanoid } from "nanoid";
import { siteConfig } from "@/config/site.config";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import { organization } from "@/db/schema/organizations";
import { subscription } from "@/db/schema/subscriptions";
import { addCredits } from "@/lib/ai/credits";
import { recordAuditEvent } from "@/lib/audit";
import { recordReferralConversion } from "@/lib/growth/referrals";
import { sendSubscriptionCancelledEmail } from "@/mail";
import { findUserIdByCustomer, saveCustomerId } from "./customers";
import { getPaymentProvider } from "./index";
import type { PaymentProviderName } from "./provider-names";
import {
  SUBSCRIPTION_CREDIT_EXPIRY_DAYS,
  subscriptionCreditReference,
} from "./subscription-credits";
import { planSubscriptionSync } from "./sync-plan";
import type { ProviderSubscription } from "./types";

export interface SyncOptions {
  /** The current period is known to be paid, so its credits are due */
  periodPaid?: boolean;
  /** Metadata from a verified webhook, for gateways that do not copy it to the subscription */
  metadata?: Record<string, string>;
  /** Amount paid for the period, if known */
  amountCents?: number | null;
  currency?: string | null;
}

const MAX_ATTEMPTS = 3;

/** Credit the referrer, if any. A failure here must not make the gateway resend a payment. */
export async function trackConversion(
  ...args: Parameters<typeof recordReferralConversion>
): Promise<void> {
  try {
    await recordReferralConversion(...args);
  } catch (error) {
    console.error("[Referrals] Failed to record conversion:", error);
  }
}

/** First candidate that is an actual user; metadata may name one that was deleted since. */
async function resolveOwner(
  provider: PaymentProviderName,
  remote: ProviderSubscription,
  metadata: Record<string, string>
): Promise<string | null> {
  if (metadata.userId) {
    const [row] = await db
      .select({ id: user.id })
      .from(user)
      .where(inArray(user.id, [metadata.userId]));
    if (row) return row.id;
  }
  return remote.customerId ? findUserIdByCustomer(provider, remote.customerId) : null;
}

/**
 * Bring our copy of a subscription in line with the gateway.
 *
 * Webhooks are treated as "something changed" signals. The state always comes from a fresh fetch,
 * so duplicated, delayed or reordered events all converge on the same row.
 */
export async function syncSubscription(
  provider: PaymentProviderName,
  providerSubscriptionId: string,
  options: SyncOptions = {},
  attempt = 1
): Promise<"synced" | "skipped"> {
  const fetchedAt = new Date();
  const remote = await getPaymentProvider(provider).getSubscription(providerSubscriptionId);
  const metadata = { ...options.metadata, ...remote.metadata };
  const ownerId = await resolveOwner(provider, remote, metadata);

  // The workspace may have been deleted between checkout and this event.
  if (metadata.organizationId) {
    const [row] = await db
      .select({ id: organization.id })
      .from(organization)
      .where(eq(organization.id, metadata.organizationId));
    if (!row) delete metadata.organizationId;
  }

  const plan = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(subscription)
      .where(eq(subscription.providerId, remote.id))
      .for("update");

    const decision = planSubscriptionSync({
      provider,
      remote,
      existing: existing ?? null,
      ownerId,
      metadata,
      fetchedAt,
      periodPaid: options.periodPaid ?? false,
      config: siteConfig,
    });
    if (decision.action === "skip") return decision;

    await tx
      .insert(subscription)
      .values({ id: nanoid(), provider, providerId: remote.id, ...decision.values })
      .onConflictDoUpdate({ target: subscription.providerId, set: decision.values });
    return decision;
  });

  if (plan.action === "skip") {
    if (plan.reason !== "stale") {
      // Usually a subscription sold outside this app through the same gateway account.
      console.warn(`[Payment] Ignored ${provider} subscription ${remote.id}: ${plan.reason}`);
      return "skipped";
    }
    // A concurrent event already stored newer state. Only this one may know that the period is
    // paid though, so fetch again rather than losing the credit grant.
    if (!options.periodPaid) return "skipped";
    if (attempt >= MAX_ATTEMPTS) throw new Error(`Could not sync ${remote.id}: superseded`);
    return syncSubscription(provider, providerSubscriptionId, options, attempt + 1);
  }

  const { values } = plan;
  if (remote.customerId) await saveCustomerId(provider, values.userId, remote.customerId);

  const planConfig = siteConfig.plans.find((item) => item.key === values.planId);

  if (plan.grantCredits && planConfig && planConfig.credits > 0) {
    const granted = await addCredits(
      values.userId,
      planConfig.credits,
      "subscription_grant",
      `Subscription credits: ${planConfig.name} plan`,
      {
        expiryDays: SUBSCRIPTION_CREDIT_EXPIRY_DAYS,
        referenceId: subscriptionCreditReference(
          provider,
          remote.id,
          values.currentPeriodStart,
          values.currentPeriodEnd
        ),
      }
    );
    if (granted) {
      const price = values.interval === "yearly" ? planConfig.yearlyPrice : planConfig.monthlyPrice;
      await trackConversion(values.userId, {
        listPriceCents: Math.round(price * 100),
        paidCents: options.amountCents,
        currency: options.currency,
      });
      recordAuditEvent({
        action: "credits.subscription_grant",
        organizationId: values.organizationId,
        targetType: "user",
        targetId: values.userId,
        metadata: { credits: planConfig.credits, provider, subscriptionId: remote.id },
      });
    }
  }

  recordAuditEvent({
    action: "billing.subscription_synced",
    organizationId: values.organizationId,
    targetType: "subscription",
    targetId: remote.id,
    metadata: { provider, userId: values.userId, planId: values.planId, status: values.status },
  });

  if (plan.newlyCanceled) {
    const [owner] = await db.select().from(user).where(eq(user.id, values.userId));
    if (owner) {
      await sendSubscriptionCancelledEmail(
        owner.email,
        owner.name || "there",
        planConfig?.name ?? values.planId,
        values.currentPeriodEnd ?? fetchedAt
      );
    }
  }

  return "synced";
}
