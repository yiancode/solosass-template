"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

interface BillingActionsProps {
  className?: string;
  // For subscription management
  hasSubscription?: boolean;
  hasStripeCustomer?: boolean;
  hasCreemCustomer?: boolean;
  subscriptionProvider?: "stripe" | "creem";
  cancelAtPeriodEnd?: boolean | null;
  // For checkout
  planKey?: string;
  packKey?: string;
  type?: "subscription" | "credits";
  interval?: "monthly" | "yearly";
  provider?: "stripe" | "creem";
}

export function BillingActions({
  className,
  hasSubscription,
  hasStripeCustomer,
  hasCreemCustomer,
  subscriptionProvider,
  planKey,
  packKey,
  type,
  interval = "monthly",
  provider = "stripe",
}: BillingActionsProps) {
  const t = useTranslations("billing");
  const tCommon = useTranslations("common");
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
        provider,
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
    const canManage = hasSubscription && (hasStripeCustomer || hasCreemCustomer);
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
