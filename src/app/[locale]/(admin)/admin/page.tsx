import { format, subDays } from "date-fns";
import { and, count, desc, eq, gte, sql, sum } from "drizzle-orm";
import { Activity, ArrowUpRight, Banknote, CreditCard, Ticket, Users, Webhook } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Metric } from "@/components/dashboard/metric";
import { UsageChart } from "@/components/dashboard/usage-chart";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { siteConfig } from "@/config/site.config";
import { db } from "@/db";
import { aiUsageLog } from "@/db/schema/ai";
import { user } from "@/db/schema/auth";
import { creditTransaction } from "@/db/schema/credits";
import { subscription } from "@/db/schema/subscriptions";
import { Link } from "@/i18n/navigation";
import { auth } from "@/lib/auth";
import { expireProPasses } from "@/lib/payment/pro-pass";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return { title: t("overview") };
}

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

  const tools = [
    { href: "/admin/users", icon: Users, name: t("users"), desc: t("toolsUsers") },
    {
      href: "/admin/coupons",
      icon: Ticket,
      name: (await getTranslations("coupons"))("title"),
      desc: t("toolsCodes"),
    },
    {
      href: "/admin/webhooks",
      icon: Webhook,
      name: (await getTranslations("webhookLogs"))("title"),
      desc: t("toolsLogs"),
    },
  ];
  const formatter = await getFormatter();
  const features = await getTranslations("dashboard");
  return (
    <div className="workspace-page space-y-5">
      <div className="page-heading">
        <h1>{t("overview")}</h1>
        <p>{t("dateRange")}</p>
      </div>
      <dl className="ledger grid grid-cols-2 lg:grid-cols-4">
        <Metric icon={Users} label={t("totalUsers")} value={formatter.number(totalUsers)}>
          {t("newLast30", { count: newUsers })}
        </Metric>
        <Metric
          icon={CreditCard}
          label={t("activeSubscriptions")}
          value={formatter.number(activeSubs)}
        >
          {t("allActive")}
        </Metric>
        <Metric
          icon={Activity}
          label={t("requestLifetime")}
          value={formatter.number(totalRequests)}
        >
          {t("requestsLast30", { count: monthRequests })}
        </Metric>
        <Metric
          icon={Banknote}
          label={t("estimatedRevenue")}
          value={formatter.number(monthlyRevenue, {
            style: "currency",
            currency: "USD",
            currencyDisplay: "narrowSymbol",
            maximumFractionDigits: 2,
            minimumFractionDigits: 0,
          })}
        >
          {t("revenueDesc")}
        </Metric>
      </dl>
      <div className="grid gap-5 xl:grid-cols-[1.9fr_1fr]">
        <UsageChart data={chartData} title={t("usageTrend")} />
        <section className="surface min-w-0 p-4 sm:p-6">
          <h2 className="mb-3 font-semibold">{t("actionsLabel")}</h2>
          <div className="divide-y">
            {tools.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group flex items-center gap-3 py-3 last:pb-0"
              >
                <span className="rounded-xl bg-muted p-2.5 text-muted-foreground group-hover:bg-brand/10 group-hover:text-brand">
                  <item.icon className="size-4" />
                </span>
                <div>
                  <div className="text-sm font-medium group-hover:text-brand">{item.name}</div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{item.desc}</p>
                </div>
                <ArrowUpRight className="ml-auto size-4 shrink-0 text-muted-foreground group-hover:text-brand" />
              </Link>
            ))}
          </div>
        </section>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{t("recentUsage")}</CardTitle>
          <p className="text-xs text-muted-foreground">
            {t("stats", { requests: monthRequests, credits: creditsPurchased })}
          </p>
        </CardHeader>
        <CardContent>
          {recentUsage.length === 0 ? (
            <p className="rounded-xl bg-muted/60 py-7 text-center text-sm text-muted-foreground">
              {t("noUsage")}
            </p>
          ) : (
            <div className="rounded-lg border overflow-x-auto">
              <table className="w-full text-sm max-md:block">
                <thead className="bg-muted/50 max-md:sr-only">
                  <tr>
                    <th className="text-left px-4 py-2 font-medium">{t("user")}</th>
                    <th className="text-left px-4 py-2 font-medium">{t("model")}</th>
                    <th className="text-left px-4 py-2 font-medium">{t("feature")}</th>
                    <th className="text-right px-4 py-2 font-medium">{t("creditsCharged")}</th>
                    <th className="text-right px-4 py-2 font-medium">{t("time")}</th>
                  </tr>
                </thead>
                <tbody className="max-md:block">
                  {recentUsage.map((log) => (
                    <tr
                      key={log.id}
                      className="border-t hover:bg-muted/20 max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto_auto] max-md:items-center max-md:gap-2 max-md:p-3 max-md:[&>td]:p-0"
                    >
                      <td className="px-4 py-2 font-mono text-xs text-muted-foreground">
                        <Link
                          className="text-brand hover:underline"
                          href={`/admin/users/${log.userId}`}
                          prefetch={false}
                        >
                          {log.userId.slice(0, 8)}…
                        </Link>
                      </td>
                      <td className="px-4 py-2 [overflow-wrap:anywhere] max-md:col-start-1 max-md:row-start-2 max-md:col-span-2">
                        {log.model}
                      </td>
                      <td className="px-4 py-2">
                        <Badge variant="secondary">{features(log.feature)}</Badge>
                      </td>
                      <td className="px-4 py-2 text-right max-md:col-start-3 max-md:row-start-2">
                        {log.creditsCharged}
                        <span className="md:hidden"> {t("creditsCharged")}</span>
                      </td>
                      <td className="px-4 py-2 text-right text-muted-foreground max-md:text-xs">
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
