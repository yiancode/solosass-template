"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { PaymentProviderName } from "@/lib/payment/provider-names";

interface BillingActionsProps {
  className?: string;
  // For subscription management
  hasSubscription?: boolean;
  /** The gateway knows this user, so its billing portal can be opened */
  hasCustomer?: boolean;
  subscriptionProvider?: PaymentProviderName;
  // For checkout
  planKey?: string;
  /** Buy on behalf of this workspace */
  organizationId?: string;
  packKey?: string;
  type?: "subscription" | "credits";
  interval?: "monthly" | "yearly";
  /** Leave unset to let the server pick a gateway */
  provider?: PaymentProviderName;
}

export function BillingActions({
  className,
  hasSubscription,
  hasCustomer,
  subscriptionProvider,
  planKey,
  organizationId,
  packKey,
  type,
  interval = "monthly",
  provider,
}: BillingActionsProps) {
  const t = useTranslations("billing");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handlePortal = async () => {
    setLoading(true);
    try {
      const portalProvider = subscriptionProvider || "stripe";
      const res = await fetch("/api/payment/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: portalProvider }),
      });
      if (!res.ok) throw new Error("Failed to open portal");
      const { url } = await res.json();
      router.push(url);
    } catch {
      toast.error(tCommon("error"));
    } finally {
      setLoading(false);
    }
  };

  const handleCheckout = async () => {
    setLoading(true);
    try {
      const body: Record<string, string> = {
        type: type ?? "subscription",
        locale,
        ...(provider && { provider }),
        ...(organizationId && { organizationId }),
      };

      if (type === "subscription" && planKey) {
        body.planKey = planKey;
        body.interval = interval;
      } else if (type === "credits" && packKey) {
        body.planKey = packKey;
      }

      const res = await fetch("/api/payment/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!res.ok) throw new Error("Checkout failed");
      const { url } = await res.json();
      router.push(url);
    } catch {
      toast.error(tCommon("error"));
    } finally {
      setLoading(false);
    }
  };

  // Subscription management button
  if (hasSubscription !== undefined) {
    const canManage = hasSubscription && hasCustomer;
    if (canManage) {
      return (
        <Button variant="outline" className={className} onClick={handlePortal} disabled={loading}>
          {loading ? t("loading") : t("manageSubscription")}
        </Button>
      );
    }
    return null;
  }

  // Checkout button
  return (
    <Button
      variant="outline"
      size="sm"
      className={className}
      onClick={handleCheckout}
      disabled={loading}
    >
      {loading ? t("loading") : type === "credits" ? t("purchase") : t("subscribe")}
    </Button>
  );
}
