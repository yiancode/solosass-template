import { History, Link2 } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { CopyLink } from "@/components/growth/copy-link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { siteConfig } from "@/config/site.config";
import { auth } from "@/lib/auth";
import { getReferralOverview } from "@/lib/growth/referrals";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("referrals");
  return { title: t("title") };
}

export default async function ReferralsPage() {
  if (!siteConfig.referrals.enabled) notFound();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");

  const [t, format, overview] = await Promise.all([
    getTranslations("referrals"),
    getFormatter(),
    getReferralOverview(session.user.id),
  ]);
  const money = (cents: number) =>
    format.number(cents / 100, {
      style: "currency",
      currency: "USD",
      currencyDisplay: "narrowSymbol",
    });

  const stats = [
    { label: t("clicks"), value: format.number(overview.clicks) },
    { label: t("signups"), value: format.number(overview.signups) },
    { label: t("conversions"), value: format.number(overview.conversions) },
    { label: t("creditsEarned"), value: format.number(overview.rewardCredits) },
    { label: t("commission"), value: money(overview.commissionCents) },
  ];

  return (
    <div className="workspace-page preferences space-y-6">
      <div className="page-heading">
        <h1>{t("title")}</h1>
        <p className="mt-1 text-muted-foreground">
          {t("subtitle", {
            referrer: siteConfig.referrals.referrerCredits,
            referred: siteConfig.referrals.referredCredits,
            rate: format.number(siteConfig.referrals.commissionRate, { style: "percent" }),
          })}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            <Link2 />
            {t("yourLink")}
          </CardTitle>
          <CardDescription>{t("yourLinkDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <CopyLink value={overview.link} label={t("copy")} />
        </CardContent>
      </Card>

      <dl className="ledger grid grid-cols-2 lg:grid-cols-5 [&_dd]:[overflow-wrap:anywhere]">
        {stats.map((stat) => (
          <div key={stat.label} className="p-4 max-lg:last:col-span-2 lg:p-5">
            <dt className="text-xs text-muted-foreground">{stat.label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{stat.value}</dd>
          </div>
        ))}
      </dl>

      <Card>
        <CardHeader>
          <CardTitle>
            <History />
            {t("recent")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {overview.recent.length === 0 ? (
            <p className="rounded-xl bg-muted/50 p-6 text-center text-sm text-muted-foreground">
              {t("empty")}
            </p>
          ) : (
            <ul className="divide-y">
              {overview.recent.map((event) => (
                <li
                  key={event.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                >
                  <span>{format.dateTime(event.createdAt, { dateStyle: "medium" })}</span>
                  <span className="flex flex-wrap items-center gap-3 tabular-nums">
                    {event.commissionCents > 0 && money(event.commissionCents)}
                    <Badge variant={event.status === "pending" ? "secondary" : "default"}>
                      {t(`status.${event.status}`)}
                    </Badge>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
