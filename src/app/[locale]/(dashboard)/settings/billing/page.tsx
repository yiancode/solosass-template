import { and, desc, eq } from "drizzle-orm";
import { Coins, CreditCard, History, Layers } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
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

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("billing");
  return { title: t("title") };
}

export default async function BillingPage() {
  const fmt = await getFormatter();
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
    <div className="workspace-page preferences space-y-6">
      <div className="page-heading">
        <h1>{t("title")}</h1>
        <p className="text-muted-foreground mt-1">{t("subtitle")}</p>
      </div>

      <section className="surface grid items-start gap-5 p-5 sm:grid-cols-2 sm:p-6">
        <div className="space-y-2">
          <h2 className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <CreditCard className="size-4 text-brand" />
            {t("currentPlan")}
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xl font-semibold capitalize sm:text-2xl">
              {activeSub ? t("planLabel", { plan: activeSub.planId }) : t("freePlanLabel")}
            </span>
            {activeSub && <Badge variant="secondary">{t("active")}</Badge>}
          </div>
          {activeSub && (
            <p className="text-sm text-muted-foreground">
              {t(activeSub.cancelAtPeriodEnd ? "endsOn" : "renewsOn", {
                date: activeSub.currentPeriodEnd
                  ? fmt.dateTime(activeSub.currentPeriodEnd, { dateStyle: "medium" })
                  : t("na"),
              })}
            </p>
          )}
          <BillingActions
            hasSubscription={!!activeSub}
            hasCustomer={!!activeSub && !!appUser?.[CUSTOMER_ID_FIELD[activeSub.provider]]}
            subscriptionProvider={activeSub?.provider}
          />
        </div>
        <div className="border-t pt-4 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6">
          <h2 className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <Coins className="size-4 text-brand" />
            {t("available")}
          </h2>
          <p className="mt-2 text-xl font-semibold text-brand tabular-nums sm:text-2xl">
            {fmt.number(creditAcc?.balance ?? 0)}{" "}
            <span className="text-sm font-normal text-muted-foreground">{t("credits")}</span>
          </p>
        </div>
      </section>
      {/* Credits */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Coins className="size-[18px] text-brand" />
            {t("creditPacks")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-3">
            {siteConfig.creditPacks.map((pack) => (
              <div
                key={pack.key}
                className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 rounded-xl border bg-muted/25 p-3 transition-colors hover:border-brand/50 lg:block lg:p-5"
              >
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <p className="font-semibold text-sm tabular-nums sm:text-base">
                    {fmt.number(pack.credits)} {t("credits")}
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
                  className="h-11 px-3 lg:w-full lg:mt-3"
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
            <CardTitle className="flex items-center gap-2">
              <Layers className="size-[18px] text-brand" />
              {t("upgradeTitle")}
            </CardTitle>
            <CardDescription className="[overflow-wrap:anywhere]">
              {billableWorkspace
                ? t("workspacePurchase", { name: billableWorkspace.name })
                : t("upgradeSubtitle")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3">
              {siteConfig.plans
                .filter((p) => p.monthlyPrice > 0)
                .map((plan) => (
                  <div
                    key={plan.key}
                    className="flex items-center gap-4 flex-wrap rounded-xl border border-brand/20 bg-brand/5 p-5"
                  >
                    <div className="mr-auto">
                      <p className="font-semibold">{plan.name}</p>
                      <p className="text-2xl font-semibold tabular-nums mt-1">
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
                      className="h-10 bg-brand-action text-white hover:bg-brand-action/90 hover:text-white"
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
            <CardTitle className="flex items-center gap-2">
              <History className="size-[18px] text-brand" />
              {t("transactionHistory")}
            </CardTitle>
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
                      {t(tx.type === "purchase" ? "purchaseCredit" : tx.type)}
                    </span>
                    <p className="text-xs text-muted-foreground">
                      {fmt.dateTime(tx.createdAt, { dateStyle: "medium", timeStyle: "short" })}
                    </p>
                    {tx.description && tx.type !== "register_gift" && (
                      <p className="text-xs text-muted-foreground">{tx.description}</p>
                    )}
                  </div>
                  <div
                    className={
                      tx.amount > 0
                        ? "shrink-0 tabular-nums text-emerald-700 dark:text-emerald-300 font-medium"
                        : "text-muted-foreground"
                    }
                  >
                    {tx.amount > 0 ? "+" : ""}
                    {fmt.number(tx.amount)} {t("credits")}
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
