type Provider = "stripe" | "creem";
type BillingInterval = "monthly" | "yearly";

interface PlanLike {
  key: string;
  stripePriceIds: { monthly: string | null; yearly: string | null };
  creemProductIds: { monthly: string | null; yearly: string | null };
}

interface CreditPackLike {
  key: string;
  stripePriceId: string;
  credits: number;
}

interface CheckoutConfigLike {
  plans: ReadonlyArray<PlanLike>;
  creditPacks: ReadonlyArray<CreditPackLike>;
}

export function parseProvider(value: unknown): Provider | null {
  return value === "stripe" || value === "creem" ? value : null;
}

export function parseBillingInterval(value: unknown): BillingInterval | null {
  return value === "monthly" || value === "yearly" ? value : null;
}

export function resolveSubscriptionPriceId(params: {
  config: CheckoutConfigLike;
  planKey: unknown;
  provider: Provider;
  interval: BillingInterval;
}): string | null {
  const plan = params.config.plans.find((p) => p.key === params.planKey);
  if (!plan) return null;

  const priceId =
    params.provider === "stripe"
      ? plan.stripePriceIds[params.interval]
      : plan.creemProductIds[params.interval];

  return priceId || null;
}

export function resolveCreditPack(params: {
  config: CheckoutConfigLike;
  planKey: unknown;
  provider: Provider;
}): { key: string; stripePriceId: string; credits: number } | null {
  if (params.provider !== "stripe") return null;

  const pack = params.config.creditPacks.find((p) => p.key === params.planKey);
  if (!pack || !pack.stripePriceId) return null;

  return {
    key: pack.key,
    stripePriceId: pack.stripePriceId,
    credits: pack.credits,
  };
}
