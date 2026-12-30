import { format, subDays } from "date-fns";
import { and, count, desc, eq, gte, sql, sum } from "drizzle-orm";
import {
  Activity,
  ArrowRight,
  ChartNoAxesCombined,
  Coins,
  ImageIcon,
  Layers,
  MessageSquarePlus,
} from "lucide-react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Metric } from "@/components/dashboard/metric";
import { UsageChart } from "@/components/dashboard/usage-chart";
import { Button } from "@/components/ui/button";
import { db } from "@/db";
import { aiUsageLog } from "@/db/schema/ai";
import { creditAccount } from "@/db/schema/credits";
import { subscription } from "@/db/schema/subscriptions";
import { Link } from "@/i18n/navigation";
import { auth } from "@/lib/auth";
import { isFeatureEnabled } from "@/lib/features";

export async function generateMetadata() {
  return { title: (await getTranslations("dashboard"))("title") };
}
export default async function DashboardPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  const userId = session.user.id;
  const now = new Date();
  const mine = eq(aiUsageLog.userId, userId);
  const [t, f, [credits], [plan], recent, daily] = await Promise.all([
    getTranslations("dashboard"),
    getFormatter(),
    db.select().from(creditAccount).where(eq(creditAccount.userId, userId)),
    db
      .select()
      .from(subscription)
      .where(and(eq(subscription.userId, userId), eq(subscription.status, "active"))),
    db.select().from(aiUsageLog).where(mine).orderBy(desc(aiUsageLog.createdAt)).limit(5),
    db
      .select({
        day: sql<string>`DATE(${aiUsageLog.createdAt})`,
        requests: count(),
        credits: sum(aiUsageLog.creditsCharged),
      })
      .from(aiUsageLog)
      .where(and(mine, gte(aiUsageLog.createdAt, subDays(now, 7))))
      .groupBy(sql`DATE(${aiUsageLog.createdAt})`),
  ]);
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = subDays(now, 6 - i);
    const row = daily.find((d) => d.day === format(date, "yyyy-MM-dd"));
    return {
      day: format(date, "MM/dd"),
      requests: row?.requests ?? 0,
      credits: Number(row?.credits ?? 0),
    };
  });
  const chat = isFeatureEnabled("aiChat"),
    image = isFeatureEnabled("aiImage");
  const link =
    "inline-flex items-center gap-1 font-medium text-brand hover:underline underline-offset-4";
  return (
    <div className="workspace-page space-y-5">
      <section className="welcome">
        <h1
          className="max-w-full truncate text-[1.625rem] font-semibold leading-snug tracking-tight md:max-w-[65%] lg:text-3xl"
          title={session.user.name}
        >
          {t("welcome", { name: session.user.name })}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("overview")}</p>
        {(chat || image) && (
          <div className="mt-6 flex flex-wrap gap-2.5">
            {chat && (
              <Button asChild className="bg-brand-action text-white hover:bg-brand-action/90">
                <Link href="/ai/chat">
                  <MessageSquarePlus />
                  {t("startChat")}
                </Link>
              </Button>
            )}
            {image && (
              <Button variant="outline" asChild>
                <Link href="/ai/image">
                  <ImageIcon />
                  {t("startImage")}
                </Link>
              </Button>
            )}
          </div>
        )}
      </section>
      <dl className="ledger grid grid-cols-2 sm:grid-cols-3">
        <Metric
          label={t("credits")}
          icon={Coins}
          value={<span className="text-brand">{f.number(credits?.balance ?? 0)}</span>}
          className="col-span-2 sm:col-span-1"
        >
          <Link href="/settings/billing" prefetch={false} className={link}>
            {t("viewBill")}
            <ArrowRight className="size-3" />
          </Link>
        </Metric>
        <Metric
          label={t("creditsUsed")}
          icon={ChartNoAxesCombined}
          value={f.number(credits?.lifetimeSpent ?? 0)}
        >
          {t("earnedLifetime", { count: f.number(credits?.lifetimeEarned ?? 0) })}
        </Metric>
        <Metric
          label={t("plan")}
          icon={Layers}
          value={<span className="capitalize">{plan?.planId ?? t("freePlan")}</span>}
        >
          <Link
            href={plan ? "/settings/billing" : "/pricing"}
            prefetch={plan ? false : undefined}
            className={link}
          >
            {t(plan ? "manage" : "upgrade")}
            <ArrowRight className="size-3" />
          </Link>
        </Metric>
      </dl>
      {(chat || image || recent.length > 0) && (
        <div className="grid gap-5 xl:grid-cols-[1.15fr_1fr]">
          <UsageChart title={t("usageTitle")} data={days} />
          <section className="surface flex min-w-0 flex-col p-4 sm:p-6">
            <h2 className="font-semibold">{t("recentUsage")}</h2>
            {recent.length === 0 ? (
              <div className="flex min-h-44 flex-1 flex-col items-center justify-center py-5 text-center">
                <Activity className="mb-3 size-10 rounded-xl bg-muted p-2.5 text-muted-foreground" />
                <h3 className="text-sm font-medium">{t("recordEmpty")}</h3>
                <p className="mt-1 max-w-64 text-xs leading-5 text-muted-foreground">
                  {t("noUsage")}
                </p>
              </div>
            ) : (
              <ul className="mt-3 divide-y">
                {recent.map((row) => (
                  <li
                    key={row.id}
                    className="flex items-center justify-between gap-3 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium" title={row.model}>
                        {row.model}
                      </p>
                      <span className="text-xs text-muted-foreground">
                        {t(row.feature)} · {format(row.createdAt, "MM/dd HH:mm")}
                      </span>
                    </div>
                    <span className="shrink-0 tabular-nums">
                      {row.creditsCharged > 0 && "−"}
                      {f.number(row.creditsCharged)} {t("creditsUnit")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
