import { findPlanByProductId } from "./checkout-guards";
import type { PaymentProviderName } from "./provider-names";
import type { ProviderSubscription, SubscriptionStatus } from "./types";

type PlanList = Parameters<typeof findPlanByProductId>[0];

export interface StoredSubscription {
  userId: string;
  organizationId: string | null;
  planId: string;
  status: SubscriptionStatus;
  interval: "monthly" | "yearly" | null;
  updatedAt: Date;
}

export type SyncPlan =
  | { action: "skip"; reason: "unknown_user" | "unknown_plan" | "stale" }
  | {
      action: "write";
      values: {
        userId: string;
        organizationId: string | null;
        planId: string;
        status: SubscriptionStatus;
        interval: "monthly" | "yearly";
        currentPeriodStart: Date | null;
        currentPeriodEnd: Date | null;
        cancelAtPeriodEnd: boolean;
        canceledAt: Date | null;
        updatedAt: Date;
      };
      /** The plan's credits are due for the current period */
      grantCredits: boolean;
      /** This write is the one that ends the subscription */
      newlyCanceled: boolean;
    };

/**
 * Decide what to store for a subscription. Pure, so every ordering can be tested.
 *
 * - `existing` ownership always wins: metadata can never move a subscription to another user.
 * - A state fetched before the stored one was fetched is stale and is dropped.
 */
export function planSubscriptionSync(params: {
  provider: PaymentProviderName;
  remote: ProviderSubscription;
  existing: StoredSubscription | null;
  /** Owner resolved from checkout metadata or the gateway's customer ID */
  ownerId: string | null;
  metadata: Record<string, string>;
  /** Taken before the request to the gateway was made */
  fetchedAt: Date;
  periodPaid: boolean;
  config: PlanList;
}): SyncPlan {
  const { provider, remote, existing, metadata, fetchedAt, config } = params;

  if (existing && existing.updatedAt > fetchedAt) return { action: "skip", reason: "stale" };

  const userId = existing?.userId ?? params.ownerId;
  if (!userId) return { action: "skip", reason: "unknown_user" };

  // The product is authoritative because plans can be switched in the gateway's own portal.
  const planId =
    findPlanByProductId(config, provider, remote.productId)?.key ??
    existing?.planId ??
    config.plans.find((plan) => plan.key === metadata.planKey)?.key;
  if (!planId) return { action: "skip", reason: "unknown_plan" };

  return {
    action: "write",
    values: {
      userId,
      organizationId: existing?.organizationId ?? metadata.organizationId ?? null,
      planId,
      status: remote.status,
      interval:
        remote.interval ??
        existing?.interval ??
        (metadata.interval === "yearly" ? "yearly" : "monthly"),
      currentPeriodStart: remote.currentPeriodStart,
      currentPeriodEnd: remote.currentPeriodEnd,
      cancelAtPeriodEnd: remote.cancelAtPeriodEnd,
      canceledAt: remote.status === "canceled" ? (remote.canceledAt ?? fetchedAt) : null,
      updatedAt: fetchedAt,
    },
    // "active" alone is not proof of payment: gateways stay active while a renewal is collected.
    grantCredits: params.periodPaid && remote.status === "active",
    newlyCanceled:
      remote.status === "canceled" && existing !== null && existing.status !== "canceled",
  };
}

// past_due included: gateways keep retrying the renewal, so it still charges the customer.
const RENEWING_STATUSES: SubscriptionStatus[] = ["active", "trialing", "past_due"];

/** Whether the gateway will charge for this subscription again unless it is canceled. */
export function willRenew(remote: Pick<ProviderSubscription, "status" | "cancelAtPeriodEnd">) {
  return RENEWING_STATUSES.includes(remote.status) && !remote.cancelAtPeriodEnd;
}
