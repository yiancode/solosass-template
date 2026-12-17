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

interface PolarSubscription {
  id: string;
  status: string;
  recurring_interval?: string;
  current_period_start?: string | null;
  current_period_end?: string | null;
  cancel_at_period_end?: boolean;
  canceled_at?: string | null;
  customer_id?: string;
  product_id?: string;
  metadata?: unknown;
}

interface PolarOrder {
  id: string;
  billing_reason: string;
  total_amount?: number;
  currency?: string;
  customer_id?: string;
  subscription_id?: string | null;
  metadata?: unknown;
}

const STATUS: Record<string, SubscriptionStatus> = {
  active: "active",
  trialing: "trialing",
  incomplete: "incomplete",
  incomplete_expired: "canceled",
  canceled: "canceled",
  trial_ended: "canceled",
  past_due: "past_due",
  unpaid: "past_due",
  paused: "past_due",
};

/**
 * Polar — merchant of record (https://polar.sh/docs/api-reference).
 */
export class PolarProvider implements PaymentProvider {
  name = "polar" as const;

  private request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const host = process.env.POLAR_SERVER === "sandbox" ? "sandbox-api.polar.sh" : "api.polar.sh";
    return paymentRequest<T>(`https://${host}/v1${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${requirePaymentEnv("POLAR_ACCESS_TOKEN")}`,
        "Polar-Version": "2026-10",
      },
      body,
    });
  }

  private async checkout(params: CheckoutParams | OneTimeParams): Promise<{ url: string }> {
    // Checkout metadata is copied to the resulting order and subscription.
    const { url } = await this.request<{ url: string }>("POST", "/checkouts/", {
      products: [params.priceId],
      customer_email: params.email,
      external_customer_id: params.userId,
      success_url: params.successUrl,
      return_url: params.cancelUrl,
      metadata: checkoutMetadata(params),
    });
    return { url };
  }

  createSubscriptionCheckout(params: CheckoutParams) {
    return this.checkout(params);
  }

  createOneTimeCheckout(params: OneTimeParams) {
    return this.checkout(params);
  }

  async createPortalSession(params: PortalParams): Promise<{ url: string }> {
    const session = await this.request<{ customer_portal_url: string }>(
      "POST",
      "/customer-sessions/",
      { customer_id: params.customerId, return_url: params.returnUrl }
    );
    return { url: session.customer_portal_url };
  }

  async cancelSubscription(providerSubscriptionId: string): Promise<void> {
    await this.request("PATCH", `/subscriptions/${encodeURIComponent(providerSubscriptionId)}`, {
      cancel_at_period_end: true,
    });
  }

  async getSubscription(providerSubscriptionId: string): Promise<ProviderSubscription> {
    const sub = await this.request<PolarSubscription>(
      "GET",
      `/subscriptions/${encodeURIComponent(providerSubscriptionId)}`
    );
    return {
      id: sub.id,
      customerId: sub.customer_id ?? null,
      productId: sub.product_id ?? null,
      status: STATUS[sub.status] ?? "incomplete",
      interval: sub.recurring_interval === "year" ? "yearly" : "monthly",
      currentPeriodStart: parseDate(sub.current_period_start),
      currentPeriodEnd: parseDate(sub.current_period_end),
      cancelAtPeriodEnd: sub.cancel_at_period_end ?? false,
      canceledAt: parseDate(sub.canceled_at),
      metadata: normalizeMetadata(sub.metadata),
    };
  }

  parseWebhookEvent(body: string, headers: Headers): ProviderWebhookEvent {
    const secret = requirePaymentEnv("POLAR_WEBHOOK_SECRET");
    // Secrets created before 2026-09-08 sign with the raw bytes of the secret string, newer ones
    // follow the Standard Webhooks key format. The secret itself does not say which it is.
    const id = verifyStandardWebhook(body, headers, [
      standardWebhookKey(secret),
      Buffer.from(secret, "utf8"),
    ]);
    const event = JSON.parse(body) as { type: string; data: unknown };
    const base = { id, type: event.type };

    if (event.type === "order.paid") {
      const order = event.data as PolarOrder;
      return {
        ...base,
        customerId: order.customer_id,
        metadata: normalizeMetadata(order.metadata),
        subscriptionId: order.subscription_id ?? undefined,
        periodPaid: Boolean(order.subscription_id),
        ...(order.billing_reason === "purchase" && {
          purchase: {
            paymentId: order.id,
            amountCents: order.total_amount ?? null,
            currency: order.currency ?? null,
          },
        }),
      };
    }

    if (event.type.startsWith("subscription.")) {
      const sub = event.data as PolarSubscription;
      return {
        ...base,
        customerId: sub.customer_id,
        metadata: normalizeMetadata(sub.metadata),
        subscriptionId: sub.id,
      };
    }

    return base;
  }
}
