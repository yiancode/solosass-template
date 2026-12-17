import {
  checkoutMetadata,
  normalizeMetadata,
  parseDate,
  paymentRequest,
  requirePaymentEnv,
} from "./http";
import { standardWebhookKey, verifyStandardWebhook } from "./signatures";
import type {
  CheckoutParams,
  OneTimeParams,
  PaymentProvider,
  PortalParams,
  ProviderSubscription,
  ProviderWebhookEvent,
  SubscriptionStatus,
} from "./types";

interface DodoSubscription {
  subscription_id: string;
  status: string;
  customer?: { customer_id: string };
  product_id?: string;
  payment_frequency_interval?: string;
  previous_billing_date?: string | null;
  next_billing_date?: string | null;
  cancel_at_next_billing_date?: boolean;
  cancelled_at?: string | null;
  trial_period_days?: number;
  metadata?: unknown;
}

interface DodoPayment {
  payment_id: string;
  subscription_id?: string | null;
  total_amount?: number;
  currency?: string;
  customer?: { customer_id: string };
  metadata?: unknown;
}

const STATUS: Record<string, SubscriptionStatus> = {
  pending: "incomplete",
  active: "active",
  past_due: "past_due",
  on_hold: "past_due",
  paused: "past_due",
  cancelled: "canceled",
  expired: "canceled",
  failed: "canceled", // the mandate was never created
};

/**
 * Dodo Payments — merchant of record (https://docs.dodopayments.com).
 */
export class DodoProvider implements PaymentProvider {
  name = "dodo" as const;

  private request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const mode = process.env.DODO_PAYMENTS_ENVIRONMENT === "test_mode" ? "test" : "live";
    return paymentRequest<T>(`https://${mode}.dodopayments.com${path}`, {
      method,
      headers: { Authorization: `Bearer ${requirePaymentEnv("DODO_PAYMENTS_API_KEY")}` },
      body,
    });
  }

  private async checkout(params: CheckoutParams | OneTimeParams): Promise<{ url: string }> {
    const session = await this.request<{ checkout_url?: string | null }>("POST", "/checkouts", {
      product_cart: [{ product_id: params.priceId, quantity: 1 }],
      customer: { email: params.email },
      return_url: params.successUrl,
      cancel_url: params.cancelUrl,
      metadata: checkoutMetadata(params),
    });
    if (!session.checkout_url) throw new Error("Dodo checkout URL is missing");
    return { url: session.checkout_url };
  }

  createSubscriptionCheckout(params: CheckoutParams) {
    return this.checkout(params);
  }

  createOneTimeCheckout(params: OneTimeParams) {
    return this.checkout(params);
  }

  async createPortalSession(params: PortalParams): Promise<{ url: string }> {
    const query = new URLSearchParams({ return_url: params.returnUrl });
    const session = await this.request<{ link: string }>(
      "POST",
      `/customers/${encodeURIComponent(params.customerId)}/customer-portal/session?${query}`
    );
    return { url: session.link };
  }

  async cancelSubscription(providerSubscriptionId: string): Promise<void> {
    await this.request("PATCH", `/subscriptions/${encodeURIComponent(providerSubscriptionId)}`, {
      cancel_at_next_billing_date: true,
    });
  }

  async getSubscription(providerSubscriptionId: string): Promise<ProviderSubscription> {
    const sub = await this.request<DodoSubscription>(
      "GET",
      `/subscriptions/${encodeURIComponent(providerSubscriptionId)}`
    );
    return {
      id: sub.subscription_id,
      customerId: sub.customer?.customer_id ?? null,
      productId: sub.product_id ?? null,
      status: STATUS[sub.status] ?? "incomplete",
      interval: sub.payment_frequency_interval === "Year" ? "yearly" : "monthly",
      currentPeriodStart: parseDate(sub.previous_billing_date),
      currentPeriodEnd: parseDate(sub.next_billing_date),
      cancelAtPeriodEnd: sub.cancel_at_next_billing_date ?? false,
      canceledAt: parseDate(sub.cancelled_at),
      metadata: normalizeMetadata(sub.metadata),
    };
  }

  parseWebhookEvent(body: string, headers: Headers): ProviderWebhookEvent {
    const secret = requirePaymentEnv("DODO_PAYMENTS_WEBHOOK_KEY");
    const id = verifyStandardWebhook(body, headers, [standardWebhookKey(secret)]);
    const event = JSON.parse(body) as { type: string; data: unknown };
    const base = { id, type: event.type };

    if (event.type === "payment.succeeded") {
      const payment = event.data as DodoPayment;
      const subscriptionId = payment.subscription_id ?? undefined;
      return {
        ...base,
        customerId: payment.customer?.customer_id,
        metadata: normalizeMetadata(payment.metadata),
        subscriptionId,
        // Zero-amount payments only authorize a mandate for a trial.
        periodPaid: subscriptionId !== undefined && (payment.total_amount ?? 0) > 0,
        ...(!subscriptionId && {
          purchase: {
            paymentId: payment.payment_id,
            amountCents: payment.total_amount ?? null,
            currency: payment.currency ?? null,
          },
        }),
      };
    }

    if (event.type.startsWith("subscription.")) {
      const sub = event.data as DodoSubscription;
      return {
        ...base,
        customerId: sub.customer?.customer_id,
        metadata: normalizeMetadata(sub.metadata),
        subscriptionId: sub.subscription_id,
        periodPaid:
          event.type === "subscription.renewed" ||
          // Dodo reports trials as active, so only count activation when there is no trial.
          (event.type === "subscription.active" && !sub.trial_period_days),
      };
    }

    return base;
  }
}
