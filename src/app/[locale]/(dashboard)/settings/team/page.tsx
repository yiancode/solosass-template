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
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:p-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">
          {active?.name ?? t("title")}
        </h1>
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

      <Card>
        <CardHeader>
          <CardTitle>{t("createTitle")}</CardTitle>
          <CardDescription>{t("createDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <CreateOrganizationForm />
        </CardContent>
      </Card>
    </div>
  );
}
