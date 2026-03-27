import { type NextRequest, NextResponse } from "next/server";
import { siteConfig } from "@/config/site.config";
import { auth } from "@/lib/auth";
import { getPaymentProvider } from "@/lib/payment";
import {
  parseBillingInterval,
  parseProvider,
  resolveCreditPack,
  resolveSubscriptionPriceId,
} from "@/lib/payment/checkout-guards";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export async function POST(request: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const {
      type,
      planKey,
      interval = "monthly",
      provider = "stripe",
      currency = "usd",
    } = await request.json();

    const parsedProvider = parseProvider(provider);
    if (!parsedProvider) {
      return NextResponse.json({ error: "Invalid payment provider" }, { status: 400 });
    }

    const billingInterval = parseBillingInterval(interval);
    if (!billingInterval) {
      return NextResponse.json({ error: "Invalid billing interval" }, { status: 400 });
    }

    const paymentProvider = getPaymentProvider(parsedProvider);
    let url: string;

    if (type === "subscription") {
      const plan = siteConfig.plans.find((p) => p.key === planKey);
      if (!plan) {
        return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
      }

      const resolvedPriceId = resolveSubscriptionPriceId({
        config: siteConfig,
        planKey,
        provider: parsedProvider,
        interval: billingInterval,
      });

      if (!resolvedPriceId) {
        return NextResponse.json({ error: "Price ID not configured" }, { status: 400 });
      }

      const result = await paymentProvider.createSubscriptionCheckout({
        userId: session.user.id,
        email: session.user.email,
        priceId: resolvedPriceId,
        planKey,
        interval: billingInterval,
        successUrl: `${APP_URL}/settings/billing?success=true`,
        cancelUrl: `${APP_URL}/settings/billing?canceled=true`,
        currency,
      });

      url = result.url;
    } else if (type === "credits") {
      const pack = resolveCreditPack({
        config: siteConfig,
        planKey,
        provider: parsedProvider,
      });

      if (!pack && parsedProvider !== "stripe") {
        return NextResponse.json(
          { error: "Credit pack checkout currently supports Stripe only" },
          { status: 400 }
        );
      }

      if (!pack) {
        return NextResponse.json({ error: "Invalid credit pack" }, { status: 400 });
      }

      const result = await paymentProvider.createOneTimeCheckout({
        userId: session.user.id,
        email: session.user.email,
        priceId: pack.stripePriceId,
        planKey: pack.key,
        description: `${pack.credits} credits`,
        successUrl: `${APP_URL}/settings/billing?success=true`,
        cancelUrl: `${APP_URL}/settings/billing?canceled=true`,
        currency,
      });

      url = result.url;
    } else {
      return NextResponse.json({ error: "Invalid checkout type" }, { status: 400 });
    }

    return NextResponse.json({ url });
  } catch (error) {
    console.error("[Checkout] Error:", error);
    return NextResponse.json({ error: "Checkout failed" }, { status: 500 });
  }
}
