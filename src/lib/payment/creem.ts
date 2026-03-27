import type { CheckoutParams, OneTimeParams, PaymentProvider, PortalParams } from "./index";

/**
 * Creem payment provider implementation.
 * Creem is a Stripe alternative with simpler pricing.
 * https://www.creem.io
 */
export class CreemProvider implements PaymentProvider {
  name = "creem" as const;

  private get apiKey() {
    const key = process.env.CREEM_API_KEY;
    if (!key) throw new Error("Missing CREEM_API_KEY");
    return key;
  }

  private get webhookSecret() {
    const secret = process.env.CREEM_WEBHOOK_SECRET;
    if (!secret) throw new Error("Missing CREEM_WEBHOOK_SECRET");
    return secret;
  }

  private get baseUrl() {
    return "https://api.creem.io/v1";
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: {
        "x-api-key": this.apiKey,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!res.ok) {
      const error = await res.text();
      throw new Error(`Creem API error: ${error}`);
    }

    return res.json() as T;
  }

  async createSubscriptionCheckout(params: CheckoutParams): Promise<{ url: string }> {
    const result = await this.request<{ checkout_url: string }>("POST", "/checkouts", {
      product_id: params.priceId,
      success_url: params.successUrl,
      customer_email: params.email,
      metadata: {
        userId: params.userId,
        planKey: params.planKey,
        interval: params.interval,
      },
    });

    return { url: result.checkout_url };
  }

  async createOneTimeCheckout(params: OneTimeParams): Promise<{ url: string }> {
    const result = await this.request<{ checkout_url: string }>("POST", "/checkouts", {
      product_id: params.priceId,
      success_url: params.successUrl,
      customer_email: params.email,
      metadata: {
        userId: params.userId,
        planKey: params.planKey,
        description: params.description,
      },
    });

    return { url: result.checkout_url };
  }

  async createPortalSession(params: PortalParams): Promise<{ url: string }> {
    // Creem uses a different portal approach
    const result = await this.request<{ portal_url: string }>("POST", "/customers/portal", {
      customer_id: params.customerId,
      return_url: params.returnUrl,
    });

    return { url: result.portal_url };
  }

  async cancelSubscription(subscriptionId: string): Promise<void> {
    await this.request("POST", `/subscriptions/${subscriptionId}/cancel`, {
      cancel_at_period_end: true,
    });
  }

  constructWebhookEvent(body: string, signature: string): unknown {
    // Creem webhook verification
    const crypto = require("node:crypto");
    const expectedSig = crypto.createHmac("sha256", this.webhookSecret).update(body).digest("hex");

    if (`sha256=${expectedSig}` !== signature) {
      throw new Error("Invalid webhook signature");
    }

    return JSON.parse(body);
  }
}
