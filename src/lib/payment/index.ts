import { CreemProvider } from "./creem";
import { DodoProvider } from "./dodo";
import { PolarProvider } from "./polar";
import type { PaymentProviderName } from "./provider-names";
import { StripeProvider } from "./stripe";
import type { PaymentProvider } from "./types";

export { PAYMENT_PROVIDERS, type PaymentProviderName } from "./provider-names";
export { resolvePaymentProvider } from "./router";
export type * from "./types";

/**
 * Unified payment layer. Business logic talks to `PaymentProvider` and never to a gateway's API.
 */
const providers: Record<PaymentProviderName, PaymentProvider> = {
  stripe: new StripeProvider(),
  creem: new CreemProvider(),
  polar: new PolarProvider(),
  dodo: new DodoProvider(),
};

export function getPaymentProvider(name: PaymentProviderName): PaymentProvider {
  return providers[name];
}

const API_KEY_ENV: Record<PaymentProviderName, string> = {
  stripe: "STRIPE_SECRET_KEY",
  creem: "CREEM_API_KEY",
  polar: "POLAR_ACCESS_TOKEN",
  dodo: "DODO_PAYMENTS_API_KEY",
};

/** Whether credentials for a gateway are present. */
export function isProviderConfigured(name: PaymentProviderName): boolean {
  return Boolean(process.env[API_KEY_ENV[name]]);
}
