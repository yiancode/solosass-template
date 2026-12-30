import { ShieldCheck, UsersRound } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { CreateOrganizationForm } from "@/components/organizations/create-organization-form";
import { TeamManager } from "@/components/organizations/team-manager";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { auth } from "@/lib/auth";
import { getWorkspaces } from "@/lib/organizations/active";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("team");
  return { title: t("title") };
}

export default async function TeamPage() {
  const t = await getTranslations("team");
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");

  const { organizations, active } = await getWorkspaces(session.user.id);

  return (
    <div className="workspace-page preferences space-y-6">
      <div className="page-heading">
        <h1>{active?.name ?? t("title")}</h1>
        <p className="mt-1 text-muted-foreground">
          {active || organizations.length === 0 ? t("subtitle") : t("selectHint")}
        </p>
      </div>

      {active && (
        <TeamManager
          key={active.id}
          organizationId={active.id}
          currentUserId={session.user.id}
          role={active.role}
        />
      )}

      <Card className="gap-5 lg:grid lg:grid-cols-[1fr_1.15fr] lg:items-center lg:gap-0 lg:py-8">
        <CardHeader className="lg:px-8">
          <UsersRound className="size-10 rounded-xl bg-brand/10 p-2 text-brand mb-2" />
          <CardTitle>{t("createTitle")}</CardTitle>
          <CardDescription>{t("createDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 lg:border-l lg:px-8">
          <CreateOrganizationForm />
          <p className="flex items-start gap-2 text-xs text-muted-foreground leading-relaxed">
            <ShieldCheck className="size-4 mt-px shrink-0" />
            {t("ownerNote")}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
