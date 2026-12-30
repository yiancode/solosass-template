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
    format.number(cents / 100, { style: "currency", currency: "USD" });

  const stats = [
    { label: t("clicks"), value: format.number(overview.clicks) },
    { label: t("signups"), value: format.number(overview.signups) },
    { label: t("conversions"), value: format.number(overview.conversions) },
    { label: t("creditsEarned"), value: format.number(overview.rewardCredits) },
    { label: t("commission"), value: money(overview.commissionCents) },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:p-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">
          {t("title")}
        </h1>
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
          <CardTitle>{t("yourLink")}</CardTitle>
          <CardDescription>{t("yourLinkDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <CopyLink value={overview.link} label={t("copy")} />
        </CardContent>
      </Card>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5 [&_dd]:[overflow-wrap:anywhere]">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-lg border p-4">
            <dt className="text-xs text-muted-foreground">{stat.label}</dt>
            <dd className="mt-1 text-xl font-bold">{stat.value}</dd>
          </div>
        ))}
      </dl>

      <Card>
        <CardHeader>
          <CardTitle>{t("recent")}</CardTitle>
        </CardHeader>
        <CardContent>
          {overview.recent.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("empty")}</p>
          ) : (
            <ul className="divide-y">
              {overview.recent.map((event) => (
                <li key={event.id} className="flex items-center justify-between py-2 text-sm">
                  <span>{format.dateTime(event.createdAt, { dateStyle: "medium" })}</span>
                  <span className="flex items-center gap-3">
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
