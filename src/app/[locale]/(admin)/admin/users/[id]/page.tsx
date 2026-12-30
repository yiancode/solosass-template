import { and, desc, eq } from "drizzle-orm";
import { Coins, CreditCard, History } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { AdminUserActions } from "@/components/admin/admin-user-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import { creditAccount, creditTransaction } from "@/db/schema/credits";
import { subscription } from "@/db/schema/subscriptions";
import { Link } from "@/i18n/navigation";
import { auth } from "@/lib/auth";
import { expireProPasses } from "@/lib/payment/pro-pass";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return { title: t("userDetail") };
}

interface UserDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ q?: string; page?: string }>;
}

export default async function UserDetailPage({ params, searchParams }: UserDetailPageProps) {
  const t = await getTranslations("admin");
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.role !== "admin") redirect("/dashboard");

  const [billing, cycle, fmt] = await Promise.all([
    getTranslations("billing"),
    getTranslations("pricing"),
    getFormatter(),
  ]);
  const { id } = await params;
  const { page, q } = await searchParams;
  const filters = new URLSearchParams();
  if (Number.isSafeInteger(Number(page)) && Number(page) > 1)
    filters.set("page", String(Number(page)));
  if (typeof q === "string" && q) filters.set("q", q);
  const listHref = filters.size ? `/admin/users?${filters}` : "/admin/users";

  const [appUser] = await db.select().from(user).where(eq(user.id, id));
  if (!appUser) notFound();

  const [creditAcc] = await db.select().from(creditAccount).where(eq(creditAccount.userId, id));

  await expireProPasses();

  const [activeSub] = await db
    .select()
    .from(subscription)
    .where(and(eq(subscription.userId, id), eq(subscription.status, "active")))
    .orderBy(desc(subscription.currentPeriodEnd));

  const transactions = await db
    .select()
    .from(creditTransaction)
    .where(eq(creditTransaction.userId, id))
    .orderBy(desc(creditTransaction.createdAt))
    .limit(50);

  const txTypeColor: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
    purchase: "default",
    subscription_grant: "default",
    register_gift: "default",
    admin_adjust: "outline",
    ai_usage: "secondary",
    refund: "outline",
    expiry: "destructive",
  };

  return (
    <div className="workspace-page space-y-6 [overflow-wrap:anywhere]">
      <Button variant="ghost" size="sm" className="-ml-3 h-10 text-muted-foreground" asChild>
        <Link href={listHref}>{t("backToUsers")}</Link>
      </Button>
      <div className="surface flex flex-wrap items-center gap-4 p-4 sm:p-6">
        <div className="flex min-w-0 flex-1 basis-64 items-start gap-3 sm:gap-5">
          <span
            aria-hidden="true"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-brand/10 text-xl font-semibold text-brand sm:size-14"
          >
            {Array.from(appUser.name || appUser.email)[0]?.toUpperCase()}
          </span>
          <div className="min-w-0">
            <h1 className="text-lg font-semibold leading-snug tracking-tight sm:text-xl">
              {appUser.name || appUser.email}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">{appUser.email}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Badge variant="secondary">
                {t(appUser.role === "admin" ? "adminRole" : "user")}
              </Badge>
              <Badge variant={appUser.banned ? "destructive" : "outline"}>
                {t(appUser.banned ? "banned" : "active")}
              </Badge>
              <span className="text-xs text-muted-foreground">
                {t("joined")} ·{" "}
                {fmt.dateTime(appUser.createdAt, { dateStyle: "medium", timeZone: "UTC" })}
              </span>
            </div>
          </div>
        </div>
        <AdminUserActions
          userId={appUser.id}
          name={appUser.name || appUser.email}
          email={appUser.email}
          role={appUser.role}
          banned={appUser.banned}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.45fr_1fr]">
        {/* Credit Account */}
        <Card>
          <CardHeader>
            <CardTitle>
              <Coins />
              {t("creditAccount")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {creditAcc ? (
              <dl className="grid grid-cols-3 divide-x rounded-xl bg-muted/50 p-2">
                {(
                  [
                    ["balance", creditAcc.balance],
                    ["lifetimeEarned", creditAcc.lifetimeEarned],
                    ["lifetimeSpent", creditAcc.lifetimeSpent],
                  ] as const
                ).map(([label, value]) => (
                  <div
                    key={label}
                    className="flex min-w-0 flex-col gap-2 px-1 py-3 text-center sm:py-4"
                  >
                    <dt className="text-xs text-muted-foreground">{t(label)}</dt>
                    <dd className="mt-auto text-xl font-semibold tabular-nums sm:text-2xl">
                      {fmt.number(value)}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-muted-foreground text-sm">{t("noTransactions")}</p>
            )}
          </CardContent>
        </Card>

        {/* Subscription */}
        <Card>
          <CardHeader>
            <CardTitle>
              <CreditCard />
              {t("subscriptionInfo")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {activeSub ? (
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t("status")}</span>
                  <Badge variant="default">{billing("active")}</Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t("plan")}</span>
                  <span className="font-medium capitalize">{activeSub.planId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t("provider")}</span>
                  <span className="font-medium capitalize">{activeSub.provider}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t("interval")}</span>
                  <span className="font-medium capitalize">
                    {cycle(activeSub.interval === "yearly" ? "yearly" : "monthly")}
                  </span>
                </div>
                {activeSub.currentPeriodEnd && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      {t(activeSub.cancelAtPeriodEnd ? "endsAt" : "renews")}
                    </span>
                    <span className="font-medium">
                      {fmt.dateTime(activeSub.currentPeriodEnd, { dateStyle: "medium" })}
                    </span>
                  </div>
                )}
                {activeSub.cancelAtPeriodEnd && (
                  <Badge variant="outline" className="border-orange-500 text-orange-600">
                    {t("cancelsAtPeriodEnd")}
                  </Badge>
                )}
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">{t("noSubscription")}</p>
            )}
          </CardContent>
        </Card>
      </div>
      {/* Credit Transactions */}
      <Card>
        <CardHeader>
          <CardTitle>
            <History />
            {t("creditTransactions")}
          </CardTitle>
          <CardDescription>
            {transactions.length} {t("records")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {transactions.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t("noTransactions")}</p>
          ) : (
            <div className="rounded-xl border overflow-hidden">
              <table className="w-full text-sm max-md:block">
                <thead className="bg-muted/50 max-md:sr-only">
                  <tr>
                    <th className="text-left px-4 py-2 font-medium">{t("transactionType")}</th>
                    <th className="text-right px-4 py-2 font-medium">{t("amount")}</th>
                    <th className="text-right px-4 py-2 font-medium">{t("balanceAfter")}</th>
                    <th className="text-left px-4 py-2 font-medium">{t("description")}</th>
                    <th className="text-right px-4 py-2 font-medium">{t("date")}</th>
                  </tr>
                </thead>
                <tbody className="max-md:block">
                  {transactions.map((tx) => (
                    <tr
                      key={tx.id}
                      className="border-t max-md:first:border-0 max-md:grid max-md:grid-cols-2 max-md:items-center max-md:p-3 max-md:gap-2 max-md:[&>td]:p-0"
                    >
                      <td className="px-4 py-2">
                        <Badge variant={txTypeColor[tx.type] ?? "secondary"}>
                          {billing(tx.type === "purchase" ? "purchaseCredit" : tx.type)}
                        </Badge>
                      </td>
                      <td
                        className={`px-4 py-2 text-right font-medium ${
                          tx.amount > 0
                            ? "text-emerald-700 dark:text-emerald-300"
                            : "text-muted-foreground"
                        }`}
                      >
                        {tx.amount > 0 ? "+" : ""}
                        {fmt.number(tx.amount)}
                      </td>
                      <td className="px-4 py-2 md:text-right max-md:text-xs">
                        <span className="md:hidden text-muted-foreground">{t("balance")} </span>
                        {fmt.number(tx.balance)}
                      </td>
                      <td className="px-4 py-2 text-muted-foreground md:max-w-[200px] max-md:order-last max-md:col-span-2 max-md:text-xs">
                        {tx.type === "register_gift" && tx.description === "Welcome gift credits"
                          ? billing("welcome")
                          : tx.description || "—"}
                      </td>
                      <td className="px-4 py-2 text-right text-muted-foreground max-md:text-xs">
                        {fmt.dateTime(tx.createdAt, { dateStyle: "short", timeStyle: "short" })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
