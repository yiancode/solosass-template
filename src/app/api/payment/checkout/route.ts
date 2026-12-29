import { type NextRequest, NextResponse } from "next/server";
import { siteConfig } from "@/config/site.config";
import { recordAuditEvent } from "@/lib/audit";
import { auth } from "@/lib/auth";
import { OrganizationError, requireOrgRole } from "@/lib/organizations";
import { getPaymentProvider, isProviderConfigured, resolvePaymentProvider } from "@/lib/payment";
import {
  parseBillingInterval,
  parseProvider,
  resolveCreditPack,
  resolveProPassPriceId,
  resolveSubscriptionPriceId,
} from "@/lib/payment/checkout-guards";

import { resolvePaymentAppUrl } from "@/lib/payment/http";

/**
 * POST /api/payment/checkout — start a checkout and return the gateway's URL.
 * `provider` is optional; without it the router picks one from currency and locale.
 */
export async function POST(request: NextRequest) {
  const APP_URL = resolvePaymentAppUrl();
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const {
      type,
      planKey,
      interval = "monthly",
      provider: requested,
      currency = "usd",
      locale,
      organizationId,
    } = await request.json();

    if (requested !== undefined && !parseProvider(requested)) {
      return NextResponse.json({ error: "Invalid payment provider" }, { status: 400 });
    }
    const billingInterval = parseBillingInterval(interval);
    if (!billingInterval) {
      return NextResponse.json({ error: "Invalid billing interval" }, { status: 400 });
    }
    if (currency !== "usd" && currency !== "cny") {
      return NextResponse.json({ error: "Invalid currency" }, { status: 400 });
    }
    if (type !== "subscription" && type !== "credits" && type !== "pro_pass") {
      return NextResponse.json({ error: "Invalid checkout type" }, { status: 400 });
    }

    const catalog = type === "credits" ? siteConfig.creditPacks : siteConfig.plans;
    if (
      !catalog.some((item) => item.key === planKey && (type !== "pro_pass" || item.key !== "free"))
    ) {
      return NextResponse.json(
        { error: type === "credits" ? "Invalid credit pack" : "Invalid plan" },
        { status: 400 }
      );
    }

    const priceFor = (provider: Parameters<typeof getPaymentProvider>[0]) =>
      type === "subscription"
        ? resolveSubscriptionPriceId({
            config: siteConfig,
            planKey,
            provider,
            interval: billingInterval,
          })
        : type === "pro_pass"
          ? resolveProPassPriceId({
              config: siteConfig,
              planKey,
              provider,
              interval: billingInterval,
            })
          : (resolveCreditPack({ config: siteConfig, planKey, provider })?.priceId ?? null);

    const provider = resolvePaymentProvider({
      requested,
      currency,
      locale: typeof locale === "string" ? locale : null,
      routing: siteConfig.payment,
      isAvailable: (name) => isProviderConfigured(name) && priceFor(name) !== null,
    });
    const priceId = provider && priceFor(provider);
    if (!provider || !priceId) {
      return NextResponse.json({ error: "Price ID not configured" }, { status: 400 });
    }

    if (organizationId !== undefined) {
      // Buying for a workspace changes its billing, so it takes an admin.
      await requireOrgRole(String(organizationId), session.user.id, "admin");
    }

    const params = {
      userId: session.user.id,
      email: session.user.email,
      priceId,
      planKey: String(planKey),
      successUrl: `${APP_URL}/settings/billing?success=true`,
      cancelUrl: `${APP_URL}/settings/billing?canceled=true`,
      currency,
      organizationId: organizationId === undefined ? undefined : String(organizationId),
    } as const;

    const gateway = getPaymentProvider(provider);
    const { url } =
      type === "subscription"
        ? await gateway.createSubscriptionCheckout({ ...params, interval: billingInterval })
        : type === "pro_pass"
          ? await gateway.createOneTimeCheckout({
              ...params,
              interval: billingInterval,
              purchaseKind: "pro_pass",
              description: String(planKey),
            })
          : await gateway.createOneTimeCheckout({ ...params, description: String(planKey) });

    recordAuditEvent({
      action: "billing.checkout_started",
      actorId: session.user.id,
      targetType: type,
      targetId: params.planKey,
      organizationId: params.organizationId,
      metadata: { provider },
      headers: request.headers,
    });

    return NextResponse.json({ url });
  } catch (error) {
    if (error instanceof OrganizationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("[Checkout] Error:", error);
    return NextResponse.json({ error: "Checkout failed" }, { status: 500 });
  }
}
