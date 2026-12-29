import { format, subDays } from "date-fns";
import { count, desc, eq, gte, sql, sum } from "drizzle-orm";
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
    creditsThisMonth,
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
    // Credits purchased this month
    db
      .select({ total: sum(creditTransaction.amount) })
      .from(creditTransaction)
      .where(
        sql`${creditTransaction.type} = 'purchase' AND ${creditTransaction.createdAt} >= ${thirtyDaysAgo}`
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
  const maxRequests = Math.max(...chartData.map((d) => d.requests), 1);

  return (
    <div className="p-6 space-y-6">
      <div>
        <h2 className="text-xl font-bold">{t("overview")}</h2>
        <p className="text-muted-foreground mt-1">{t("lastDays")}</p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t("totalUsers")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{totalUsers}</p>
            <p className="text-xs text-muted-foreground mt-1">
              +{newUsers} {t("thisMonth")}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t("activeSubscriptions")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{activeSubs}</p>
            <p className="text-xs text-muted-foreground mt-1">
              ${monthlyRevenue.toFixed(0)} {t("mrr")}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t("aiRequests")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{totalRequests}</p>
            <p className="text-xs text-muted-foreground mt-1">
              {monthRequests} {t("thisMonth")}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t("revenue")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">${monthlyRevenue.toFixed(0)}</p>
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
          <div className="flex items-end gap-2 h-32">
            {chartData.map((d) => (
              <div key={d.day} className="flex flex-col items-center gap-1 flex-1">
                <span className="text-xs text-muted-foreground">{d.requests}</span>
                <div
                  className="w-full rounded-t bg-primary/80 transition-all min-h-[2px]"
                  style={{ height: `${(d.requests / maxRequests) * 100}px` }}
                />
                <span className="text-xs text-muted-foreground">{d.day}</span>
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-4 text-xs text-muted-foreground">
            <span>
              {t("requests")}: {monthRequests} {t("thisMonth")}
            </span>
            <span>
              {t("creditsConsumed")}: {creditsThisMonth.toLocaleString()} {t("thisMonth")}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Recent Usage Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("recentUsage")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border overflow-hidden">
            <table className="w-full text-sm">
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
        </CardContent>
      </Card>
    </div>
  );
}
