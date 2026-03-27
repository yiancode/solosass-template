import Stripe from "stripe";
import type { CheckoutParams, OneTimeParams, PaymentProvider, PortalParams } from "./index";

export class StripeProvider implements PaymentProvider {
  name = "stripe" as const;

  private get client() {
    return new Stripe(process.env.STRIPE_SECRET_KEY ?? "");
  }

  async createSubscriptionCheckout(params: CheckoutParams): Promise<{ url: string }> {
    const { userId, email, priceId, successUrl, cancelUrl, currency = "usd" } = params;

    const paymentMethodTypes: Stripe.Checkout.SessionCreateParams.PaymentMethodType[] =
      currency === "cny" ? ["card", "wechat_pay", "alipay"] : ["card"];

    const session = await this.client.checkout.sessions.create({
      mode: "subscription",
      customer_email: email,
      payment_method_types: paymentMethodTypes,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: successUrl,
      cancel_url: cancelUrl,
      metadata: {
        userId,
        planKey: params.planKey,
        interval: params.interval,
      },
      subscription_data: {
        metadata: {
          userId,
          planKey: params.planKey,
          interval: params.interval,
        },
      },
    });

    if (!session.url) throw new Error("Stripe checkout session URL is null");
    return { url: session.url };
  }

  async createOneTimeCheckout(params: OneTimeParams): Promise<{ url: string }> {
    const {
      userId,
      email,
      priceId,
      planKey,
      description,
      successUrl,
      cancelUrl,
      currency = "usd",
    } = params;

    const paymentMethodTypes: Stripe.Checkout.SessionCreateParams.PaymentMethodType[] =
      currency === "cny" ? ["card", "wechat_pay", "alipay"] : ["card"];

    const session = await this.client.checkout.sessions.create({
      mode: "payment",
      customer_email: email,
      payment_method_types: paymentMethodTypes,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: successUrl,
      cancel_url: cancelUrl,
      metadata: {
        userId,
        planKey,
        description,
      },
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

  async cancelSubscription(subscriptionId: string): Promise<void> {
    await this.client.subscriptions.update(subscriptionId, {
      cancel_at_period_end: true,
    });
  }

  constructWebhookEvent(body: string, signature: string): Stripe.Event {
    return this.client.webhooks.constructEvent(
      body,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET ?? ""
    );
  }
}
