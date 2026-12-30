"use client";

import { ArrowRight, Check } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site.config";
import { useRouter } from "@/i18n/navigation";
import { useSession } from "@/lib/auth/client";
import { cn } from "@/lib/utils";

const maxSavings = Math.max(
  0,
  ...siteConfig.plans.map(({ monthlyPrice, yearlyPrice }) => {
    if (!monthlyPrice || !yearlyPrice) return 0;
    return Math.round((1 - yearlyPrice / (monthlyPrice * 12)) * 100);
  })
);

export function Pricing({
  showProPass = false,
  standalone = false,
}: {
  showProPass?: boolean;
  standalone?: boolean;
}) {
  const Heading = standalone ? "h1" : "h2";
  const t = useTranslations("pricing");
  const billing = useTranslations("billing");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const format = useFormatter();
  const router = useRouter();
  const { data: session, isPending } = useSession();
  const [interval, setInterval] = useState<"monthly" | "yearly">("monthly");
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);

  const price = (amount: number) =>
    format.number(amount, {
      style: "currency",
      currency: "USD",
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
      maximumFractionDigits: 2,
    });

  const handleCheckout = async (
    planKey: string,
    isFree: boolean,
    type: "subscription" | "pro_pass" = "subscription"
  ) => {
    if (!session || isFree) {
      router.push(session ? "/dashboard" : "/sign-up");
      return;
    }
    setLoadingPlan(`${planKey}:${type}`);
    try {
      const res = await fetch("/api/payment/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, planKey, interval, locale }),
      });
      if (!res.ok) throw new Error("Checkout failed");
      const { url } = await res.json();
      if (!url || typeof url !== "string") throw new Error("Missing checkout URL");
      window.location.href = url;
    } catch {
      toast.error(billing("checkoutError"));
    } finally {
      setLoadingPlan(null);
    }
  };

  return (
    <section
      id="pricing"
      aria-labelledby="pricing-title"
      className="scroll-mt-20 border-y border-slate-200/80 bg-slate-50/60 py-10 text-slate-950 sm:py-16 dark:border-white/10 dark:bg-white/[0.02] dark:text-slate-50"
    >
      <div className="mx-auto max-w-4xl px-5 sm:px-8">
        <div className="mb-7 text-center sm:mb-10">
          <Heading id="pricing-title" className="text-3xl font-semibold tracking-tight md:text-4xl">
            {t("title")}
          </Heading>
          <p className="mx-auto mt-3 max-w-lg text-pretty leading-relaxed text-slate-600 dark:text-slate-400">
            {t("subtitle")}
          </p>
          <fieldset className="mt-5 inline-flex sm:mt-7 rounded-full bg-slate-200/70 p-1 text-sm font-medium dark:bg-white/10">
            <legend className="sr-only">{t("billingCycle")}</legend>
            {(["monthly", "yearly"] as const).map((cycle) => (
              <button
                key={cycle}
                type="button"
                aria-pressed={interval === cycle}
                disabled={!!loadingPlan}
                onClick={() => setInterval(cycle)}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-full px-4 min-h-10 transition-colors focus-visible:outline-2 focus-visible:outline-blue-500",
                  interval === cycle
                    ? "bg-white shadow-sm dark:bg-slate-700"
                    : "text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white"
                )}
              >
                {t(cycle)}
                {cycle === "yearly" && maxSavings > 0 && (
                  <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                    {t("savePercent", { percent: maxSavings })}
                  </span>
                )}
              </button>
            ))}
          </fieldset>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {siteConfig.plans.map((plan) => {
            const isFree = plan.monthlyPrice === 0;
            const yearly = interval === "yearly" && !isFree;
            const monthlyPrice = yearly ? plan.yearlyPrice / 12 : plan.monthlyPrice;
            const credits = isFree
              ? t("signupCredits", { count: siteConfig.auth.newUserCredits })
              : t("creditsPerMonth", { count: plan.credits });
            const action = isFree
              ? t(session ? "dashboard" : "getStarted")
              : t("choosePlan", { name: plan.name });

            return (
              <article
                key={plan.key}
                className={cn(
                  "flex flex-col rounded-2xl border bg-white p-5 sm:p-8 dark:bg-slate-950",
                  plan.popular
                    ? "border-brand shadow-lg shadow-blue-900/5"
                    : "border-slate-200 dark:border-white/15"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xl font-semibold">{t("planName", { name: plan.name })}</h3>
                  {plan.popular && (
                    <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-brand dark:bg-blue-400/15 dark:text-blue-300">
                      {t("mostPopular")}
                    </span>
                  )}
                </div>
                <div
                  className="mt-4 sm:mt-6 text-sm text-slate-600 dark:text-slate-400"
                  aria-live="polite"
                >
                  <span className="me-1 text-4xl sm:text-5xl font-semibold tracking-tight text-slate-950 tabular-nums dark:text-white">
                    {price(monthlyPrice)}
                  </span>
                  {t("perMonth")}
                  <p className="mt-2">
                    {isFree
                      ? t("noSubscription")
                      : yearly
                        ? t("billedYearly", { amount: price(plan.yearlyPrice) })
                        : t("billedMonthly")}
                  </p>
                </div>
                <ul className="my-4 flex-1 space-y-2 border-t pt-4 sm:my-6 sm:space-y-3 sm:pt-6 text-sm text-slate-700 dark:text-slate-200">
                  {[credits, ...plan.features.map((key) => t(`features.${key}`))].map((feature) => (
                    <li key={feature} className="flex items-start gap-3">
                      <Check
                        aria-hidden="true"
                        className="mt-0.5 size-4 shrink-0 text-brand dark:text-blue-400"
                      />
                      {feature}
                    </li>
                  ))}
                </ul>
                <Button
                  className={cn(
                    "h-11 w-full rounded-lg font-semibold",
                    plan.popular && "bg-brand-action text-white hover:bg-blue-700"
                  )}
                  variant={plan.popular ? "default" : "outline"}
                  disabled={isPending || !!loadingPlan}
                  onClick={() => handleCheckout(plan.key, isFree)}
                >
                  {loadingPlan === `${plan.key}:subscription` ? tCommon("loading") : action}
                  <ArrowRight aria-hidden="true" />
                </Button>
                {!isFree && showProPass && (
                  <>
                    <Button
                      className="mt-3 h-11 w-full rounded-lg border-blue-300 text-blue-700 hover:bg-blue-50 dark:border-blue-400/40 dark:text-blue-300 dark:hover:bg-blue-400/10"
                      variant="outline"
                      disabled={isPending || !!loadingPlan}
                      onClick={() => handleCheckout(plan.key, false, "pro_pass")}
                    >
                      {loadingPlan === `${plan.key}:pro_pass`
                        ? tCommon("loading")
                        : t("oneTimePass")}
                    </Button>
                    <p className="mt-2 text-center text-xs text-slate-500 dark:text-slate-400">
                      {t(
                        interval === "yearly" ? "oneTimePassYearlyNote" : "oneTimePassMonthlyNote"
                      )}
                    </p>
                  </>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
