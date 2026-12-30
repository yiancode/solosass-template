import { and, desc, eq } from "drizzle-orm";
import { Activity, ArrowRight, MessageSquare } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { db } from "@/db";
import { aiUsageLog } from "@/db/schema/ai";
import { creditAccount } from "@/db/schema/credits";
import { subscription } from "@/db/schema/subscriptions";
import { Link } from "@/i18n/navigation";
import { auth } from "@/lib/auth";
import { isFeatureEnabled } from "@/lib/features";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const t = await getTranslations("dashboard");
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");

  const [creditAcc] = await db
    .select()
    .from(creditAccount)
    .where(eq(creditAccount.userId, session.user.id));

  const [activeSub] = await db
    .select()
    .from(subscription)
    .where(and(eq(subscription.userId, session.user.id), eq(subscription.status, "active")));

  const recentUsage = await db
    .select()
    .from(aiUsageLog)
    .where(eq(aiUsageLog.userId, session.user.id))
    .orderBy(desc(aiUsageLog.createdAt))
    .limit(5);

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:p-8 lg:py-10">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere] sm:text-3xl">
          {t("welcome", { name: session.user.name })}
        </h1>
        <p className="text-sm text-muted-foreground mt-1.5">{t("overview")}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 mb-5 [&>[data-slot=card]]:min-w-0 [&>[data-slot=card]]:gap-3 [&_p]:[overflow-wrap:anywhere]">
        <Card className="col-span-2 sm:col-span-1 bg-brand/[.04] border-brand/20">
          <CardHeader>
            <CardTitle className="text-sm font-medium text-brand">{t("credits")}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold tracking-tight tabular-nums">
              {creditAcc?.balance ?? 0}
            </p>
            <p className="text-xs text-muted-foreground mt-1.5">
              {t("earnedLifetime", { count: creditAcc?.lifetimeEarned ?? 0 })}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-muted-foreground">{t("plan")}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold tracking-tight tabular-nums capitalize">
              {activeSub ? activeSub.planId : t("freePlan")}
            </p>
            {activeSub && (
              <Badge variant="secondary" className="mt-1 text-xs">
                {t("active")}
              </Badge>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t("creditsUsed")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold tracking-tight tabular-nums">
              {creditAcc?.lifetimeSpent ?? 0}
            </p>
            <p className="text-xs text-muted-foreground mt-1.5">{t("allTime")}</p>
          </CardContent>
        </Card>
      </div>

      {(isFeatureEnabled("aiChat") || !activeSub) && (
        <div className="flex flex-wrap gap-3 mb-8">
          {isFeatureEnabled("aiChat") && (
            <Button asChild className="h-11 bg-brand-action text-white hover:bg-brand-action/90">
              <Link href="/ai/chat">
                <MessageSquare />
                {t("startChat")}
              </Link>
            </Button>
          )}
          {!activeSub && (
            <Button variant="outline" asChild className="h-11">
              <Link href="/pricing">
                {t("upgrade")}
                <ArrowRight />
              </Link>
            </Button>
          )}
        </div>
      )}

      {(recentUsage.length > 0 || isFeatureEnabled("aiChat") || isFeatureEnabled("aiImage")) && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("recentUsage")}</CardTitle>
          </CardHeader>
          <CardContent>
            {recentUsage.length === 0 ? (
              <div className="flex flex-col items-center gap-3 pb-5 text-center text-sm text-muted-foreground">
                <Activity className="size-6" />
                <p>{t("noUsage")}</p>
              </div>
            ) : (
              <div className="space-y-2">
                {recentUsage.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between gap-3 text-sm py-2 border-b last:border-0"
                  >
                    <div>
                      <span className="font-medium [overflow-wrap:anywhere]">{log.model}</span>
                      <span className="text-muted-foreground ml-2">({log.feature})</span>
                    </div>
                    <div className="shrink-0 text-muted-foreground">
                      -{log.creditsCharged} {t("creditsUnit")}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
