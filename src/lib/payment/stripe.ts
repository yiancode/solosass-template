import Stripe from "stripe";
import { checkoutMetadata, normalizeMetadata, requirePaymentEnv } from "./http";
import type {
  CheckoutParams,
  OneTimeParams,
  PaymentProvider,
  PortalParams,
  ProviderSubscription,
  ProviderWebhookEvent,
  SubscriptionStatus,
} from "./types";

const STATUS: Record<Stripe.Subscription.Status, SubscriptionStatus> = {
  active: "active",
  trialing: "trialing",
  incomplete: "incomplete",
  incomplete_expired: "canceled",
  canceled: "canceled",
  past_due: "past_due",
  unpaid: "past_due",
  paused: "past_due",
};

/** Stripe references are either an ID or the expanded object. */
function idOf(value: string | { id: string } | null | undefined): string | null {
  return typeof value === "string" ? value : (value?.id ?? null);
}

function paymentMethods(
  currency: "usd" | "cny" = "usd"
): Stripe.Checkout.SessionCreateParams.PaymentMethodType[] {
  return currency === "cny" ? ["card", "wechat_pay", "alipay"] : ["card"];
}

export class StripeProvider implements PaymentProvider {
  name = "stripe" as const;

  private get client() {
    return new Stripe(requirePaymentEnv("STRIPE_SECRET_KEY"));
  }

  async createSubscriptionCheckout(params: CheckoutParams): Promise<{ url: string }> {
    const metadata = checkoutMetadata(params);
    const session = await this.client.checkout.sessions.create({
      mode: "subscription",
      customer_email: params.email,
      payment_method_types: paymentMethods(params.currency),
      line_items: [{ price: params.priceId, quantity: 1 }],
      success_url: params.successUrl,
      cancel_url: params.cancelUrl,
      metadata,
      subscription_data: { metadata },
    });

    if (!session.url) throw new Error("Stripe checkout session URL is null");
    return { url: session.url };
  }

  async createOneTimeCheckout(params: OneTimeParams): Promise<{ url: string }> {
    const methods = paymentMethods(params.currency);
    const session = await this.client.checkout.sessions.create({
      mode: "payment",
      customer_email: params.email,
      payment_method_types: methods,
      // Stripe requires the client type whenever WeChat Pay is offered.
      ...(methods.includes("wechat_pay") && {
        payment_method_options: { wechat_pay: { client: "web" } },
      }),
      line_items: [{ price: params.priceId, quantity: 1 }],
      success_url: params.successUrl,
      cancel_url: params.cancelUrl,
      metadata: { ...checkoutMetadata(params), description: params.description },
    });

    if (!session.url) throw new Error("Stripe checkout session URL is null");
    return { url: session.url };
  }

  async createPortalSession(params: PortalParams): Promise<{ url: string }> {
    const session = await this.client.billingPortal.sessions.create({
      customer: params.customerId,
      return_url: params.returnUrl,
    });
    return { url: session.url };
  }

  async cancelSubscription(providerSubscriptionId: string): Promise<void> {
    await this.client.subscriptions.update(providerSubscriptionId, { cancel_at_period_end: true });
  }

  async getSubscription(providerSubscriptionId: string): Promise<ProviderSubscription> {
    const sub = await this.client.subscriptions.retrieve(providerSubscriptionId);
    const price = sub.items.data[0]?.price;
    return {
      id: sub.id,
      customerId: idOf(sub.customer),
      productId: price?.id ?? null,
      status: STATUS[sub.status],
      interval: price?.recurring?.interval === "year" ? "yearly" : "monthly",
      currentPeriodStart: new Date(sub.current_period_start * 1000),
      currentPeriodEnd: new Date(sub.current_period_end * 1000),
      cancelAtPeriodEnd: sub.cancel_at_period_end,
      canceledAt: sub.canceled_at ? new Date(sub.canceled_at * 1000) : null,
      metadata: normalizeMetadata(sub.metadata),
    };
  }

  parseWebhookEvent(body: string, headers: Headers): ProviderWebhookEvent {
    const event = this.client.webhooks.constructEvent(
      body,
      headers.get("stripe-signature") ?? "",
      requirePaymentEnv("STRIPE_WEBHOOK_SECRET")
    );
    const base = { id: event.id, type: event.type };

    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object;
        return {
          ...base,
          customerId: idOf(session.customer),
          metadata: normalizeMetadata(session.metadata),
          subscriptionId: idOf(session.subscription) ?? undefined,
          // Delayed methods complete the session first and confirm the money later.
          ...(session.mode === "payment" &&
            session.payment_status !== "unpaid" && {
              purchase: { paymentId: session.id },
              amountCents: session.amount_total,
              currency: session.currency,
            }),
        };
      }

      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
      case "customer.subscription.paused":
      case "customer.subscription.resumed":
        return { ...base, subscriptionId: event.data.object.id };

      case "invoice.paid":
      case "invoice.payment_succeeded": {
        // Events use the endpoint's API version, and newer versions moved this field.
        const invoice = event.data.object as Stripe.Invoice & {
          parent?: {
            subscription_details?: { subscription?: string | Stripe.Subscription };
          } | null;
        };
        const subscriptionId =
          idOf(invoice.subscription) ?? idOf(invoice.parent?.subscription_details?.subscription);
        return {
          ...base,
          subscriptionId: subscriptionId ?? undefined,
          periodPaid: true,
          amountCents: invoice.amount_paid,
          currency: invoice.currency,
        };
      }

      default:
        return base;
    }
  }
}
