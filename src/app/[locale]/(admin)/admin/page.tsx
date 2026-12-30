import { format, subDays } from "date-fns";
import { and, count, desc, eq, gte, sql, sum } from "drizzle-orm";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { siteConfig } from "@/config/site.config";
import { db } from "@/db";
import { aiUsageLog } from "@/db/schema/ai";
import { user } from "@/db/schema/auth";
import { creditTransaction } from "@/db/schema/credits";
import { subscription } from "@/db/schema/subscriptions";
import { auth } from "@/lib/auth";
import { expireProPasses } from "@/lib/payment/pro-pass";

export const metadata: Metadata = { title: "Admin Overview" };

export default async function AdminOverviewPage() {
  const t = await getTranslations("admin");
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.role !== "admin") redirect("/dashboard");

  await expireProPasses();

  const thirtyDaysAgo = subDays(new Date(), 30);
  const sevenDaysAgo = subDays(new Date(), 7);

  // Generate last 7 days date strings for trend
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = subDays(new Date(), 6 - i);
    return format(d, "yyyy-MM-dd");
  });

  const [
    totalUsers,
    newUsers,
    activeSubs,
    totalRequests,
    monthRequests,
    recentUsage,
    creditsPurchased,
    dailyUsage,
  ] = await Promise.all([
    db
      .select({ count: count() })
      .from(user)
      .then((r) => r[0].count),
    db
      .select({ count: count() })
      .from(user)
      .where(gte(user.createdAt, thirtyDaysAgo))
      .then((r) => r[0].count),
    db
      .select({ count: count() })
      .from(subscription)
      .where(eq(subscription.status, "active"))
      .then((r) => r[0].count),
    db
      .select({ count: count() })
      .from(aiUsageLog)
      .then((r) => r[0].count),
    db
      .select({ count: count() })
      .from(aiUsageLog)
      .where(gte(aiUsageLog.createdAt, thirtyDaysAgo))
      .then((r) => r[0].count),
    db.select().from(aiUsageLog).orderBy(desc(aiUsageLog.createdAt)).limit(15),
    // Purchased credits over the same rolling window as requests.
    db
      .select({ total: sum(creditTransaction.amount) })
      .from(creditTransaction)
      .where(
        and(eq(creditTransaction.type, "purchase"), gte(creditTransaction.createdAt, thirtyDaysAgo))
      )
      .then((r) => Number(r[0].total ?? 0)),
    // Daily AI usage last 7 days
    db
      .select({
        day: sql<string>`DATE(${aiUsageLog.createdAt})`,
        requests: count(),
        credits: sum(aiUsageLog.creditsCharged),
      })
      .from(aiUsageLog)
      .where(gte(aiUsageLog.createdAt, sevenDaysAgo))
      .groupBy(sql`DATE(${aiUsageLog.createdAt})`)
      .orderBy(sql`DATE(${aiUsageLog.createdAt})`),
  ]);

  // Estimate monthly revenue from active subscriptions
  const activeSubsList = await db
    .select({ planId: subscription.planId, interval: subscription.interval })
    .from(subscription)
    .where(eq(subscription.status, "active"));

  const monthlyRevenue = activeSubsList.reduce((acc, sub) => {
    const plan = siteConfig.plans.find((p) => p.key === sub.planId);
    if (!plan) return acc;
    return acc + (sub.interval === "yearly" ? plan.yearlyPrice / 12 : plan.monthlyPrice);
  }, 0);

  // Build daily map for chart
  const dailyMap = new Map(
    dailyUsage.map((d) => [d.day, { requests: d.requests, credits: Number(d.credits ?? 0) }])
  );
  const chartData = last7Days.map((day) => ({
    day: format(new Date(`${day}T00:00:00`), "MM/dd"),
    requests: dailyMap.get(day)?.requests ?? 0,
    credits: dailyMap.get(day)?.credits ?? 0,
  }));
  const maxRequests = Math.max(...chartData.map((d) => d.requests));

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:p-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("overview")}</h1>
        <p className="text-muted-foreground mt-1">{t("lastDays")}</p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 [&>[data-slot=card]]:min-w-0 [&>[data-slot=card]]:gap-3 [&_[data-slot=card-title]]:leading-snug [&_[data-slot=card-content]]:mt-auto [&_p]:[overflow-wrap:anywhere]">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t("totalUsers")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums sm:text-3xl">{totalUsers}</p>
            <p className="text-xs text-muted-foreground mt-1">
              {t("newLast30", { count: newUsers })}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t("activeSubscriptions")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums sm:text-3xl">{activeSubs}</p>
            <p className="text-xs text-muted-foreground mt-1">
              ${monthlyRevenue.toFixed(0)} {t("mrr")}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t("aiRequests")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums sm:text-3xl">{totalRequests}</p>
            <p className="text-xs text-muted-foreground mt-1">
              {t("requestsLast30", { count: monthRequests })}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t("estimatedRevenue")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums sm:text-3xl">
              ${monthlyRevenue.toFixed(0)}
            </p>
            <p className="text-xs text-muted-foreground mt-1">{t("revenueDesc")}</p>
          </CardContent>
        </Card>
      </div>

      {/* AI Usage Trend Chart (Pure CSS bar chart) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("usageTrend")}</CardTitle>
        </CardHeader>
        <CardContent>
          {maxRequests === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{t("noTrend")}</p>
          ) : (
            <div className="flex items-end gap-1 h-36 sm:gap-3">
              {chartData.map((d) => (
                <div key={d.day} className="flex min-w-0 flex-col items-center gap-1 flex-1">
                  <span
                    className="max-w-full truncate text-xs tabular-nums text-muted-foreground"
                    title={String(d.requests)}
                  >
                    {d.requests}
                  </span>
                  <div
                    className="w-full rounded-t bg-brand/80"
                    style={{ height: `${(d.requests / maxRequests) * 100}px` }}
                  />
                  <span className="text-[10px] sm:text-xs text-muted-foreground">{d.day}</span>
                </div>
              ))}
            </div>
          )}
          <p className="mt-4 text-xs text-muted-foreground">
            {t("stats", { requests: monthRequests, credits: creditsPurchased })}
          </p>
        </CardContent>
      </Card>

      {/* Recent Usage Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("recentUsage")}</CardTitle>
        </CardHeader>
        <CardContent>
          {recentUsage.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noUsage")}</p>
          ) : (
            <div className="rounded-lg border overflow-x-auto">
              <table className="w-full min-w-[34rem] text-sm">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="text-left px-4 py-2 font-medium">{t("user")}</th>
                    <th className="text-left px-4 py-2 font-medium">{t("model")}</th>
                    <th className="text-left px-4 py-2 font-medium">{t("feature")}</th>
                    <th className="text-right px-4 py-2 font-medium">{t("creditsCharged")}</th>
                    <th className="text-right px-4 py-2 font-medium">{t("time")}</th>
                  </tr>
                </thead>
                <tbody>
                  {recentUsage.map((log) => (
                    <tr key={log.id} className="border-t hover:bg-muted/20">
                      <td className="px-4 py-2 font-mono text-xs text-muted-foreground">
                        {log.userId.slice(0, 8)}…
                      </td>
                      <td className="px-4 py-2">{log.model}</td>
                      <td className="px-4 py-2">
                        <Badge variant="secondary">{log.feature}</Badge>
                      </td>
                      <td className="px-4 py-2 text-right">{log.creditsCharged}</td>
                      <td className="px-4 py-2 text-right text-muted-foreground">
                        {format(log.createdAt, "MM/dd HH:mm")}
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
