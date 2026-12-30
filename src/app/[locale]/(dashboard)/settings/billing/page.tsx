import { format } from "date-fns";
import { and, desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { BillingActions } from "@/components/billing/billing-actions";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { siteConfig } from "@/config/site.config";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import { creditAccount, creditTransaction } from "@/db/schema/credits";
import { subscription } from "@/db/schema/subscriptions";
import { auth } from "@/lib/auth";
import { getWorkspaces } from "@/lib/organizations/active";
import { hasRole } from "@/lib/organizations/policy";
import { CUSTOMER_ID_FIELD } from "@/lib/payment/customers";
import { expireProPasses, isProPassId } from "@/lib/payment/pro-pass";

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

  // Passes end on their own date; close any that ran out before reading Pro status.
  await expireProPasses();

  const activeSubs = await db
    .select()
    .from(subscription)
    .where(and(eq(subscription.userId, session.user.id), eq(subscription.status, "active")));
  // Prefer a renewing subscription (so it can be managed); otherwise the pass that ends last.
  const activeSub =
    activeSubs.find((sub) => !isProPassId(sub.providerId)) ??
    [...activeSubs].sort(
      (a, b) => (b.currentPeriodEnd?.getTime() ?? 0) - (a.currentPeriodEnd?.getTime() ?? 0)
    )[0];

  // Subscriptions bought while a workspace is selected are attributed to it.
  const { active: workspace } = await getWorkspaces(session.user.id);
  const billableWorkspace = workspace && hasRole(workspace.role, "admin") ? workspace : null;

  const recentTransactions = await db
    .select()
    .from(creditTransaction)
    .where(eq(creditTransaction.userId, session.user.id))
    .orderBy(desc(creditTransaction.createdAt))
    .limit(10);

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:p-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground mt-1">{t("subtitle")}</p>
      </div>

      {/* Current Plan */}
      <Card>
        <CardHeader>
          <CardTitle>{t("currentPlan")}</CardTitle>
          {activeSub && (
            <CardDescription>
              {t(activeSub.cancelAtPeriodEnd ? "endsOn" : "renewsOn", {
                date: activeSub.currentPeriodEnd
                  ? format(activeSub.currentPeriodEnd, "MMM d, yyyy")
                  : "N/A",
              })}
            </CardDescription>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold capitalize">
                {activeSub ? t("planLabel", { plan: activeSub.planId }) : t("freePlanLabel")}
              </p>
              {activeSub && (
                <Badge variant={activeSub.status === "active" ? "default" : "secondary"}>
                  {t("active")}
                </Badge>
              )}
            </div>
            <BillingActions
              hasSubscription={!!activeSub}
              hasCustomer={!!activeSub && !!appUser?.[CUSTOMER_ID_FIELD[activeSub.provider]]}
              subscriptionProvider={activeSub?.provider}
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
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-3">
            {siteConfig.creditPacks.map((pack) => (
              <div
                key={pack.key}
                className="flex flex-wrap items-center gap-3 rounded-lg border p-3 lg:block lg:p-4"
              >
                <div className="mr-auto">
                  <p className="font-semibold tabular-nums">
                    {pack.credits.toLocaleString()} {t("credits")}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {t("expiresIn", { days: pack.expiryDays })}
                  </p>
                </div>
                <p className="text-lg font-semibold tabular-nums lg:mt-3 lg:text-2xl">
                  ${pack.price}
                </p>
                <BillingActions
                  packKey={pack.key}
                  type="credits"
                  className="h-10 lg:w-full lg:mt-3"
                />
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
            <div className="grid gap-3">
              {siteConfig.plans
                .filter((p) => p.monthlyPrice > 0)
                .map((plan) => (
                  <div
                    key={plan.key}
                    className="flex items-center gap-4 flex-wrap rounded-lg border p-4"
                  >
                    <div className="mr-auto">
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
                    </div>
                    <BillingActions
                      planKey={plan.key}
                      type="subscription"
                      interval="monthly"
                      organizationId={billableWorkspace?.id}
                      className="h-10"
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
                  className="flex items-center justify-between gap-3 [overflow-wrap:anywhere] text-sm py-2 border-b last:border-0"
                >
                  <div>
                    <span className="capitalize">
                      {tx.type === "register_gift" ? t("welcome") : tx.type.replace(/_/g, " ")}
                    </span>
                    {tx.description && tx.type !== "register_gift" && (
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
