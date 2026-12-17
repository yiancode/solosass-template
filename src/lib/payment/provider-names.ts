/**
 * Every payment gateway the template can talk to.
 * Kept free of runtime imports so the DB schema, API routes and client components can share it.
 */
export const PAYMENT_PROVIDERS = ["stripe", "creem", "polar", "dodo"] as const;

export type PaymentProviderName = (typeof PAYMENT_PROVIDERS)[number];

export function isPaymentProviderName(value: unknown): value is PaymentProviderName {
  return typeof value === "string" && (PAYMENT_PROVIDERS as readonly string[]).includes(value);
}
