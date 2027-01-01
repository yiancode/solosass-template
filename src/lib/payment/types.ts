import type { PaymentProviderName } from "./provider-names";

export type BillingInterval = "monthly" | "yearly";
export type SubscriptionStatus = "active" | "canceled" | "past_due" | "trialing" | "incomplete";

interface BaseCheckoutParams {
  userId: string;
  email: string;
  /** Price or product ID at the gateway */
  priceId: string;
  planKey: string;
  successUrl: string;
  cancelUrl: string;
  currency?: "usd" | "cny";
  /** Workspace the purchase is made for */
  organizationId?: string;
  /** Marks special purchases, e.g. "pro_pass" for a one-time Pro pass */
  purchaseKind?: string;
}

/** A one-time Pro pass: Pro access for a fixed span, paid once, never renewed. */
export interface ProPassParams extends BaseCheckoutParams {
  interval: BillingInterval;
  description: string;
  purchaseKind: "pro_pass";
}

export interface CheckoutParams extends BaseCheckoutParams {
  interval: BillingInterval;
}

export interface OneTimeParams extends BaseCheckoutParams {
  description: string;
  interval?: BillingInterval;
}

export interface PortalParams {
  customerId: string;
  returnUrl: string;
}

/** A subscription as the gateway reports it right now, normalized across gateways. */
export interface ProviderSubscription {
  id: string;
  customerId: string | null;
  /** Price or product ID, matched against the plan config */
  productId: string | null;
  status: SubscriptionStatus;
  interval: BillingInterval | null;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  canceledAt: Date | null;
  metadata: Record<string, string>;
}

/** What a verified webhook means to us, independent of which gateway sent it. */
export interface ProviderWebhookEvent {
  /** Stable across redeliveries of the same event */
  id: string;
  type: string;
  /** Set when a subscription may have changed; it is re-fetched rather than read from the event */
  subscriptionId?: string;
  /** The event proves that the subscription's current period has been paid for */
  periodPaid?: boolean;
  /** A completed one-time purchase */
  purchase?: { paymentId: string; orderId?: string; transactionId?: string };
  /** What the customer paid, when the event says so */
  amountCents?: number | null;
  currency?: string | null;
  customerId?: string | null;
  /** Metadata we attached at checkout, as echoed back by the event */
  metadata?: Record<string, string>;
  reversal?: {
    kind: "refund" | "dispute";
    reversalId: string;
    paymentId?: string;
    checkoutId?: string;
    orderId?: string;
    transactionId?: string;
    amountCents?: number | null;
    totalPaidCents?: number | null;
    currency?: string | null;
    reason?: string | null;
  };
}

export interface PaymentProvider {
  name: PaymentProviderName;
  createSubscriptionCheckout(params: CheckoutParams): Promise<{ url: string }>;
  createOneTimeCheckout(params: OneTimeParams): Promise<{ url: string }>;
  createPortalSession(params: PortalParams): Promise<{ url: string }>;
  /** Cancel at the end of the paid period */
  cancelSubscription(providerSubscriptionId: string): Promise<void>;
  /** Fetch the canonical state from the gateway */
  getSubscription(providerSubscriptionId: string): Promise<ProviderSubscription>;
  /** Verify the signature and normalize the event. Throws if the signature is invalid. */
  parseWebhookEvent(body: string, headers: Headers): ProviderWebhookEvent;
}
