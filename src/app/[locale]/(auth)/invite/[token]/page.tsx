import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AcceptInvite } from "@/components/organizations/accept-invite";
import { Button } from "@/components/ui/button";
import { auth } from "@/lib/auth";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("team");
  // The URL contains the invite token, so keep it out of indexes and Referer headers.
  return { title: t("inviteHeading"), robots: { index: false }, referrer: "no-referrer" };
}

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const t = await getTranslations("team");
  const tAuth = await getTranslations("auth");
  const session = await auth.api.getSession({ headers: await headers() });

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm space-y-6 text-center">
        <h1 className="text-2xl font-bold tracking-tight">{t("inviteHeading")}</h1>
        {session ? (
          <>
            <p className="text-sm text-muted-foreground">
              {t("inviteSignedInAs", { email: session.user.email })}
            </p>
            <AcceptInvite token={token} />
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">{t("inviteSignInHint")}</p>
            <div className="flex justify-center gap-2">
              <Button asChild>
                <Link href="/sign-in">{tAuth("signIn")}</Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/sign-up">{tAuth("signUp")}</Link>
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
