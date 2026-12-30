import { format } from "date-fns";
import { and, desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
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

export const metadata: Metadata = { title: "User Details" };

interface UserDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function UserDetailPage({ params }: UserDetailPageProps) {
  const t = await getTranslations("admin");
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.role !== "admin") redirect("/dashboard");

  const { id } = await params;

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
    <div className="mx-auto px-4 py-6 sm:p-6 max-w-4xl space-y-6 [overflow-wrap:anywhere]">
      {/* Back button */}
      <Button variant="ghost" size="sm" asChild>
        <Link href="/admin/users">{t("backToUsers")}</Link>
      </Button>

      {/* User header */}
      <div>
        <h1 className="text-2xl font-bold">{appUser.name}</h1>
        <p className="text-muted-foreground">{appUser.email}</p>
        <div className="flex gap-2 mt-2">
          <Badge variant={appUser.role === "admin" ? "default" : "secondary"}>
            {appUser.role || "user"}
          </Badge>
          {appUser.banned && <Badge variant="destructive">{t("banned")}</Badge>}
        </div>
      </div>

      {/* Credit Account */}
      <Card>
        <CardHeader>
          <CardTitle>{t("creditAccount")}</CardTitle>
          <CardDescription>
            {t("userDetail")}: {appUser.email}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {creditAcc ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border p-4 text-center">
                <p className="text-2xl font-bold">{creditAcc.balance.toLocaleString()}</p>
                <p className="text-xs text-muted-foreground mt-1">{t("balance")}</p>
              </div>
              <div className="rounded-lg border p-4 text-center">
                <p className="text-2xl font-bold text-green-600">
                  {creditAcc.lifetimeEarned.toLocaleString()}
                </p>
                <p className="text-xs text-muted-foreground mt-1">{t("lifetimeEarned")}</p>
              </div>
              <div className="rounded-lg border p-4 text-center">
                <p className="text-2xl font-bold text-muted-foreground">
                  {creditAcc.lifetimeSpent.toLocaleString()}
                </p>
                <p className="text-xs text-muted-foreground mt-1">{t("lifetimeSpent")}</p>
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">{t("noTransactions")}</p>
          )}
        </CardContent>
      </Card>

      {/* Subscription */}
      <Card>
        <CardHeader>
          <CardTitle>{t("subscriptionInfo")}</CardTitle>
        </CardHeader>
        <CardContent>
          {activeSub ? (
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("status")}</span>
                <Badge variant="default">{activeSub.status}</Badge>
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
                <span className="font-medium capitalize">{activeSub.interval}</span>
              </div>
              {activeSub.currentPeriodEnd && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t("renews")}</span>
                  <span className="font-medium">
                    {format(activeSub.currentPeriodEnd, "MMM d, yyyy")}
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

      {/* Credit Transactions */}
      <Card>
        <CardHeader>
          <CardTitle>{t("creditTransactions")}</CardTitle>
          <CardDescription>
            {transactions.length} {t("records")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {transactions.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t("noTransactions")}</p>
          ) : (
            <div className="rounded-lg border overflow-x-auto">
              <table className="w-full min-w-[34rem] text-sm">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="text-left px-4 py-2 font-medium">{t("transactionType")}</th>
                    <th className="text-right px-4 py-2 font-medium">{t("amount")}</th>
                    <th className="text-right px-4 py-2 font-medium">{t("balanceAfter")}</th>
                    <th className="text-left px-4 py-2 font-medium">{t("description")}</th>
                    <th className="text-right px-4 py-2 font-medium">{t("date")}</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((tx) => (
                    <tr key={tx.id} className="border-t hover:bg-muted/20">
                      <td className="px-4 py-2">
                        <Badge variant={txTypeColor[tx.type] ?? "secondary"}>
                          {tx.type.replace(/_/g, " ")}
                        </Badge>
                      </td>
                      <td
                        className={`px-4 py-2 text-right font-medium ${
                          tx.amount > 0 ? "text-green-600" : "text-muted-foreground"
                        }`}
                      >
                        {tx.amount > 0 ? "+" : ""}
                        {tx.amount}
                      </td>
                      <td className="px-4 py-2 text-right">{tx.balance}</td>
                      <td className="px-4 py-2 text-muted-foreground max-w-[200px] truncate">
                        {tx.description || "—"}
                      </td>
                      <td className="px-4 py-2 text-right text-muted-foreground">
                        {format(tx.createdAt, "MM/dd HH:mm")}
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
