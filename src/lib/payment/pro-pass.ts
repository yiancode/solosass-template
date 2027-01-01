import { and, eq, like, lte, sql } from "drizzle-orm";
import { nanoid } from "nanoid";
import { siteConfig } from "@/config/site.config";
import { db } from "@/db";
import { organization } from "@/db/schema/organizations";
import { subscription } from "@/db/schema/subscriptions";
import type { PaymentProviderName } from "./provider-names";
import type { BillingInterval } from "./types";

/**
 * One-time Pro passes (Creem one-time products, which can be paid with Alipay).
 *
 * A pass is stored as a subscription row that never renews: its providerId carries this prefix,
 * so code that talks to the gateway (renewal re-sync, account deletion) can skip it.
 */
export const PRO_PASS_PREFIX = "onetime-pass:";
export const PRO_PASS_PURCHASE_KIND = "pro_pass";

export const PRO_PASS_DAYS: Record<BillingInterval, number> = { monthly: 30, yearly: 365 };

export function proPassProviderId(provider: PaymentProviderName, paymentId: string) {
  return `${PRO_PASS_PREFIX}${provider}:${paymentId}`;
}

export function isProPassId(providerId: string | null | undefined) {
  return typeof providerId === "string" && providerId.startsWith(PRO_PASS_PREFIX);
}

/** Credits granted by a pass, matching what the recurring plan grants over the same span. */
export function proPassCredits(interval: BillingInterval, monthlyCredits: number) {
  return interval === "yearly" ? monthlyCredits * 12 : monthlyCredits;
}

/** Pass credits stay usable for the whole pass. */
export function proPassCreditExpiryDays(interval: BillingInterval) {
  return PRO_PASS_DAYS[interval] + 5;
}

export function proPassCreditReference(provider: PaymentProviderName, paymentId: string) {
  return `${provider}:checkout:${paymentId}:credits`;
}

export interface ProPassPeriod {
  start: Date;
  end: Date;
}

/**
 * When a new pass starts and ends. It begins after the latest future period end the user already
 * has (a running subscription or an earlier pass), otherwise now.
 */
export function planProPassPeriod(
  existing: ReadonlyArray<{ status: string; currentPeriodEnd: Date | null }>,
  interval: BillingInterval,
  now: Date
): ProPassPeriod {
  let start = now;
  for (const row of existing) {
    if (row.status !== "active" && row.status !== "trialing") continue;
    if (row.currentPeriodEnd && row.currentPeriodEnd > start) start = row.currentPeriodEnd;
  }
  const end = new Date(start.getTime() + PRO_PASS_DAYS[interval] * 24 * 60 * 60 * 1000);
  return { start, end };
}

export interface GrantProPassInput {
  provider: PaymentProviderName;
  paymentId: string;
  userId: string;
  interval: BillingInterval;
  organizationId?: string | null;
  now?: Date;
}

/**
 * Record a paid pass. Safe to repeat: the row is keyed by the checkout, and a repeat returns the
 * period stored the first time without extending anything again.
 */
export async function grantProPass(
  input: GrantProPassInput,
  executor: Pick<typeof db, "transaction"> = db
): Promise<{ created: boolean; period: ProPassPeriod }> {
  const providerId = proPassProviderId(input.provider, input.paymentId);
  const now = input.now ?? new Date();

  return executor.transaction(async (tx) => {
    // FOR UPDATE cannot lock a user's first pass before it exists.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${input.userId}))`);
    const rows = await tx
      .select()
      .from(subscription)
      .where(eq(subscription.userId, input.userId))
      .for("update");

    const existing = rows.find((row) => row.providerId === providerId);
    if (existing) {
      return {
        created: false,
        period: {
          start: existing.currentPeriodStart ?? existing.createdAt,
          end: existing.currentPeriodEnd ?? existing.createdAt,
        },
      };
    }

    let organizationId: string | null = input.organizationId ?? null;
    if (organizationId) {
      const [org] = await tx
        .select({ id: organization.id })
        .from(organization)
        .where(eq(organization.id, organizationId));
      if (!org) organizationId = null;
    }

    const period = planProPassPeriod(rows, input.interval, now);
    await tx.insert(subscription).values({
      id: nanoid(),
      userId: input.userId,
      organizationId,
      provider: input.provider,
      providerId,
      planId: "pro",
      status: "active",
      interval: input.interval,
      currentPeriodStart: period.start,
      currentPeriodEnd: period.end,
      cancelAtPeriodEnd: true,
      canceledAt: null,
    });
    return { created: true, period };
  });
}

/** Mark passes whose end has passed as canceled, so status-based Pro checks stop counting them. */
export async function expireProPasses(now = new Date()): Promise<number> {
  const expired = await db
    .update(subscription)
    .set({ status: "canceled", canceledAt: now, updatedAt: now })
    .where(
      and(
        eq(subscription.status, "active"),
        like(subscription.providerId, `${PRO_PASS_PREFIX}%`),
        lte(subscription.currentPeriodEnd, now)
      )
    )
    .returning({ id: subscription.id });
  return expired.length;
}

/** End the pass bought by a checkout, after that payment was refunded or disputed. */
export async function revokeProPass(
  provider: PaymentProviderName,
  paymentId: string,
  now = new Date(),
  executor: Pick<typeof db, "update"> = db
): Promise<boolean> {
  const rows = await executor
    .update(subscription)
    .set({ status: "canceled", canceledAt: now, updatedAt: now })
    .where(
      and(
        eq(subscription.providerId, proPassProviderId(provider, paymentId)),
        eq(subscription.status, "active")
      )
    )
    .returning({ id: subscription.id });
  return rows.length > 0;
}

export interface ProPassLike {
  interval: BillingInterval;
  days: number;
  credits: number;
  price: number;
  productId: string;
}

/** The pass a checkout's metadata refers to, or null when it is not a pass purchase. */
export function resolveProPassFromMetadata(
  metadata: Record<string, string> | null | undefined,
  config: {
    plans: ReadonlyArray<{
      key: string;
      credits: number;
      monthlyPrice: number;
      yearlyPrice: number;
      creemProPassProductIds?: { monthly: string | null; yearly: string | null };
    }>;
  } = siteConfig
): ProPassLike | null {
  if (metadata?.purchaseKind !== PRO_PASS_PURCHASE_KIND) return null;
  const interval = metadata.interval;
  if (interval !== "monthly" && interval !== "yearly") return null;
  const plan = config.plans.find((p) => p.key === metadata.planKey);
  if (!plan || plan.key === "free") return null;
  return {
    interval,
    days: PRO_PASS_DAYS[interval],
    credits: proPassCredits(interval, plan.credits),
    price: interval === "yearly" ? plan.yearlyPrice : plan.monthlyPrice,
    productId: plan.creemProPassProductIds?.[interval] || "",
  };
}
