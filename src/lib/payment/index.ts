/**
 * Unified payment provider interface.
 * Swap between Stripe and Creem without changing business logic.
 */

export interface CheckoutParams {
  userId: string;
  email: string;
  priceId: string;
  planKey: string;
  interval: "monthly" | "yearly";
  successUrl: string;
  cancelUrl: string;
  currency?: "usd" | "cny";
}

export interface OneTimeParams {
  userId: string;
  email: string;
  priceId: string;
  planKey: string;
  description: string;
  successUrl: string;
  cancelUrl: string;
  currency?: "usd" | "cny";
}

export interface PortalParams {
  customerId: string;
  returnUrl: string;
}

export interface PaymentProvider {
  name: "stripe" | "creem";
  createSubscriptionCheckout(params: CheckoutParams): Promise<{ url: string }>;
  createOneTimeCheckout(params: OneTimeParams): Promise<{ url: string }>;
  createPortalSession(params: PortalParams): Promise<{ url: string }>;
  cancelSubscription(subscriptionId: string): Promise<void>;
  constructWebhookEvent(body: string, signature: string): unknown;
}

export { CreemProvider } from "./creem";
export { StripeProvider } from "./stripe";

/**
 * Get the appropriate payment provider based on config.
 * Can be extended to return different providers per currency/region.
 */
export function getPaymentProvider(provider: "stripe" | "creem" = "stripe"): PaymentProvider {
  if (provider === "creem") {
    const { CreemProvider } = require("./creem");
    return new CreemProvider();
  }
  const { StripeProvider } = require("./stripe");
  return new StripeProvider();
}
