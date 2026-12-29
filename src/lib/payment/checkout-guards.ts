import { isPaymentProviderName, type PaymentProviderName } from "./provider-names";
import type { BillingInterval } from "./types";

interface PriceIds {
  monthly: string | null;
  yearly: string | null;
}

interface PlanLike {
  key: string;
  stripePriceIds: PriceIds;
  creemProductIds: PriceIds;
  polarProductIds: PriceIds;
  dodoProductIds: PriceIds;
}

interface CreditPackLike {
  key: string;
  credits: number;
  stripePriceId: string;
  creemProductId: string;
  polarProductId: string;
  dodoProductId: string;
}

const PLAN_PRICE_FIELD = {
  stripe: "stripePriceIds",
  creem: "creemProductIds",
  polar: "polarProductIds",
  dodo: "dodoProductIds",
} as const satisfies Record<PaymentProviderName, keyof PlanLike>;

const PACK_PRICE_FIELD = {
  stripe: "stripePriceId",
  creem: "creemProductId",
  polar: "polarProductId",
  dodo: "dodoProductId",
} as const satisfies Record<PaymentProviderName, keyof CreditPackLike>;

export function parseProvider(value: unknown): PaymentProviderName | null {
  return isPaymentProviderName(value) ? value : null;
}

export function parseBillingInterval(value: unknown): BillingInterval | null {
  return value === "monthly" || value === "yearly" ? value : null;
}

export function resolveSubscriptionPriceId(params: {
  config: { plans: ReadonlyArray<PlanLike> };
  planKey: unknown;
  provider: PaymentProviderName;
  interval: BillingInterval;
}): string | null {
  const plan = params.config.plans.find((p) => p.key === params.planKey);
  return plan?.[PLAN_PRICE_FIELD[params.provider]][params.interval] || null;
}

/** Reverse lookup: which plan does a gateway's price or product ID belong to? */
export function findPlanByProductId<T extends PlanLike>(
  config: { plans: ReadonlyArray<T> },
  provider: PaymentProviderName,
  productId: string | null
): T | null {
  if (!productId) return null;
  return (
    config.plans.find((plan) => {
      const ids = plan[PLAN_PRICE_FIELD[provider]];
      return ids.monthly === productId || ids.yearly === productId;
    }) ?? null
  );
}

export function resolveCreditPack(params: {
  config: { creditPacks: ReadonlyArray<CreditPackLike> };
  planKey: unknown;
  provider: PaymentProviderName;
}): { key: string; priceId: string; credits: number } | null {
  const pack = params.config.creditPacks.find((p) => p.key === params.planKey);
  const priceId = pack?.[PACK_PRICE_FIELD[params.provider]];
  if (!pack || !priceId) return null;
  return { key: pack.key, priceId, credits: pack.credits };
}

interface ProPassPlanLike extends PlanLike {
  creemProPassProductIds?: PriceIds;
}

/** Product ID of a one-time Pro pass. Only Creem sells passes today. */
export function resolveProPassPriceId(params: {
  config: { plans: ReadonlyArray<ProPassPlanLike> };
  planKey: unknown;
  provider: PaymentProviderName;
  interval: BillingInterval;
}): string | null {
  if (params.provider !== "creem") return null;
  const plan = params.config.plans.find((p) => p.key === params.planKey);
  return plan?.creemProPassProductIds?.[params.interval] || null;
}
