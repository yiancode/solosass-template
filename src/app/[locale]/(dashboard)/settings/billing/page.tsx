import { format } from "date-fns";
import { and, desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { BillingActions } from "@/components/billing/billing-actions";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { siteConfig } from "@/config/site.config";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import { creditAccount, creditTransaction } from "@/db/schema/credits";
import { subscription } from "@/db/schema/subscriptions";
import { auth } from "@/lib/auth";

export const metadata: Metadata = { title: "Billing" };

export default async function BillingPage() {
  const t = await getTranslations("billing");
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");

  const [appUser] = await db.select().from(user).where(eq(user.id, session.user.id));

  const [creditAcc] = await db
    .select()
    .from(creditAccount)
    .where(eq(creditAccount.userId, session.user.id));

  const [activeSub] = await db
    .select()
    .from(subscription)
    .where(and(eq(subscription.userId, session.user.id), eq(subscription.status, "active")));

  const recentTransactions = await db
    .select()
    .from(creditTransaction)
    .where(eq(creditTransaction.userId, session.user.id))
    .orderBy(desc(creditTransaction.createdAt))
    .limit(10);

  return (
    <div className="p-6 max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <p className="text-muted-foreground mt-1">{t("subtitle")}</p>
      </div>

      {/* Current Plan */}
      <Card>
        <CardHeader>
          <CardTitle>{t("currentPlan")}</CardTitle>
          <CardDescription>
            {activeSub
              ? t("renewsOn", {
                  date: activeSub.currentPeriodEnd
                    ? format(activeSub.currentPeriodEnd, "MMM d, yyyy")
                    : "N/A",
                })
              : t("freePlan")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-semibold capitalize">
                {activeSub
                  ? t("planLabel", { plan: activeSub.planId })
                  : t("freePlanLabel")}
              </p>
              {activeSub && (
                <Badge variant={activeSub.status === "active" ? "default" : "secondary"}>
                  {activeSub.status}
                </Badge>
              )}
            </div>
            <BillingActions
              hasSubscription={!!activeSub}
              hasStripeCustomer={!!appUser?.stripeCustomerId}
              hasCreemCustomer={!!appUser?.creemCustomerId}
              subscriptionProvider={activeSub?.provider}
              cancelAtPeriodEnd={activeSub?.cancelAtPeriodEnd}
            />
          </div>
        </CardContent>
      </Card>

      {/* Credits */}
      <Card>
        <CardHeader>
          <CardTitle>{t("creditPacks")}</CardTitle>
          <CardDescription>
            {t("currentBalance", { count: creditAcc?.balance ?? 0 })}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {siteConfig.creditPacks.map((pack) => (
              <div key={pack.key} className="rounded-lg border p-4">
                <p className="font-semibold">
                  {pack.credits.toLocaleString()} {t("credits")}
                </p>
                <p className="text-2xl font-bold mt-1">${pack.price}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {t("expiresIn", { days: pack.expiryDays })}
                </p>
                <BillingActions packKey={pack.key} type="credits" className="w-full mt-3" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Subscription Plans (only show if no active subscription) */}
      {!activeSub && (
        <Card>
          <CardHeader>
            <CardTitle>{t("upgradeTitle")}</CardTitle>
            <CardDescription>{t("upgradeSubtitle")}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {siteConfig.plans
                .filter((p) => p.monthlyPrice > 0)
                .map((plan) => (
                  <div key={plan.key} className="rounded-lg border p-4">
                    <p className="font-semibold">{plan.name}</p>
                    <p className="text-2xl font-bold mt-1">
                      ${plan.monthlyPrice}
                      <span className="text-sm font-normal text-muted-foreground">
                        {t("perMonth")}
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {t("creditsPerMonth", { count: plan.credits })}
                    </p>
                    <BillingActions
                      planKey={plan.key}
                      type="subscription"
                      interval="monthly"
                      className="w-full mt-3"
                    />
                  </div>
                ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Transaction History */}
      {recentTransactions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{t("transactionHistory")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {recentTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between text-sm py-2 border-b last:border-0"
                >
                  <div>
                    <span className="capitalize">{tx.type.replace(/_/g, " ")}</span>
                    {tx.description && (
                      <p className="text-xs text-muted-foreground">{tx.description}</p>
                    )}
                  </div>
                  <div
                    className={
                      tx.amount > 0 ? "text-green-600 font-medium" : "text-muted-foreground"
                    }
                  >
                    {tx.amount > 0 ? "+" : ""}
                    {tx.amount} {t("credits")}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
