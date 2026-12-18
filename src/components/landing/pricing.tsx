"use client";

import { Check } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { siteConfig } from "@/config/site.config";
import { useSession } from "@/lib/auth/client";
import { cn } from "@/lib/utils";

export function Pricing() {
  const t = useTranslations("pricing");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const { data: session } = useSession();
  const [interval, setInterval] = useState<"monthly" | "yearly">("monthly");
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);

  const handleCheckout = async (planKey: string, isFree: boolean) => {
    if (isFree) {
      window.location.href = session ? "/dashboard" : "/sign-up";
      return;
    }
    if (!session) {
      window.location.href = "/sign-up";
      return;
    }
    setLoadingPlan(planKey);
    try {
      const res = await fetch("/api/payment/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "subscription", planKey, interval, locale }),
      });
      if (!res.ok) throw new Error("Checkout failed");
      const { url } = await res.json();
      window.location.href = url;
    } catch {
      toast.error(tCommon("error"));
    } finally {
      setLoadingPlan(null);
    }
  };

  // Calculate yearly savings percentage
  const getSavingsPercent = (plan: (typeof siteConfig.plans)[number]) => {
    if (!plan.yearlyPrice || !plan.monthlyPrice) return 0;
    const annualMonthly = plan.monthlyPrice * 12;
    return Math.round(((annualMonthly - plan.yearlyPrice) / annualMonthly) * 100);
  };

  return (
    <section id="pricing" className="py-20">
      <div className="container mx-auto max-w-5xl px-4">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl">{t("title")}</h2>
          <p className="mt-4 text-lg text-muted-foreground">{t("subtitle")}</p>

          {/* Interval toggle */}
          <div className="mt-6 inline-flex items-center rounded-full border p-1">
            <button
              type="button"
              onClick={() => setInterval("monthly")}
              className={cn(
                "rounded-full px-4 py-1.5 text-sm transition-colors",
                interval === "monthly"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {t("monthly")}
            </button>
            <button
              type="button"
              onClick={() => setInterval("yearly")}
              className={cn(
                "rounded-full px-4 py-1.5 text-sm transition-colors",
                interval === "yearly"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {t("yearly")}
              {siteConfig.plans.some((p) => getSavingsPercent(p) > 0) && (
                <span className="ml-1.5 text-xs text-green-600 font-medium">
                  {t("savePercent", {
                    percent: String(Math.max(...siteConfig.plans.map((p) => getSavingsPercent(p)))),
                  })}
                </span>
              )}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:gap-12">
          {siteConfig.plans.map((plan) => {
            const isFree = plan.monthlyPrice === 0;
            const displayPrice =
              interval === "monthly" ? plan.monthlyPrice : Math.floor(plan.yearlyPrice / 12);
            const savings = getSavingsPercent(plan);
            const isLoading = loadingPlan === plan.key;

            return (
              <Card
                key={plan.key}
                className={cn(
                  "relative",
                  plan.popular && "border-primary shadow-lg shadow-primary/10"
                )}
              >
                {plan.popular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <Badge>{t("mostPopular")}</Badge>
                  </div>
                )}

                <CardHeader>
                  <CardTitle>{plan.name}</CardTitle>
                  <CardDescription>
                    <span className="text-3xl font-bold text-foreground">${displayPrice}</span>
                    <span className="text-muted-foreground">{t("perMonth")}</span>
                    {interval === "yearly" && plan.yearlyPrice > 0 && (
                      <span className="ml-2 text-xs text-muted-foreground">
                        (${plan.yearlyPrice}/year)
                      </span>
                    )}
                    {interval === "yearly" && savings > 0 && !isFree && (
                      <span className="ml-2 inline-flex items-center rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700 dark:bg-green-900/30 dark:text-green-400">
                        {t("savePercent", { percent: String(savings) })}
                      </span>
                    )}
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  <p className="text-sm text-muted-foreground">
                    {isFree
                      ? t("signupCredits", { count: siteConfig.auth.newUserCredits })
                      : t("creditsPerMonth", { count: plan.credits })}
                  </p>

                  <ul className="space-y-2">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-center gap-2 text-sm">
                        <Check className="h-4 w-4 text-primary flex-shrink-0" />
                        {feature}
                      </li>
                    ))}
                  </ul>

                  <Button
                    className="w-full"
                    variant={plan.popular ? "default" : "outline"}
                    disabled={isLoading}
                    onClick={() => handleCheckout(plan.key, isFree)}
                  >
                    {isLoading ? tCommon("loading") : t("getStarted")}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </section>
  );
}
