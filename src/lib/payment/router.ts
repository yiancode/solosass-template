import { isPaymentProviderName, type PaymentProviderName } from "./provider-names";

export interface PaymentRoutingConfig {
  /** Used when nothing more specific applies */
  defaultProvider: PaymentProviderName;
  /** Preferred gateway for a currency, e.g. Stripe for CNY (WeChat Pay and Alipay) */
  byCurrency: Partial<Record<string, PaymentProviderName>>;
  /** Preferred gateway for a UI locale */
  byLocale: Partial<Record<string, PaymentProviderName>>;
  /** Tried in order when the preferred gateway is not set up */
  fallbackOrder: readonly PaymentProviderName[];
}

/**
 * Pick the gateway for a checkout.
 *
 * An explicit request is honored or refused, never silently swapped. Otherwise the first usable
 * gateway wins, from most to least specific: currency, locale, default, fallback order.
 *
 * @param isAvailable - whether a gateway has credentials and a price for what is being bought
 * @returns null when no suitable gateway is configured
 */
export function resolvePaymentProvider(params: {
  requested?: unknown;
  currency?: string | null;
  locale?: string | null;
  routing: PaymentRoutingConfig;
  isAvailable: (provider: PaymentProviderName) => boolean;
}): PaymentProviderName | null {
  const { requested, currency, locale, routing, isAvailable } = params;

  if (requested !== undefined && requested !== null) {
    return isPaymentProviderName(requested) && isAvailable(requested) ? requested : null;
  }

  const candidates = [
    currency ? routing.byCurrency[currency.toLowerCase()] : undefined,
    locale ? routing.byLocale[locale.toLowerCase()] : undefined,
    routing.defaultProvider,
    ...routing.fallbackOrder,
  ];
  return candidates.find((name) => name !== undefined && isAvailable(name)) ?? null;
}
