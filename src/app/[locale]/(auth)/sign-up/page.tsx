import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { siteConfig } from "@/config/site.config";
import { getEnabledOAuthProviders, isEmailVerificationEnabled } from "@/lib/auth/providers";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign Up",
};

export default async function SignUpPage() {
  const t = await getTranslations("auth");

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center">
          <Link href="/" className="inline-block text-2xl font-bold tracking-tight">
            {siteConfig.name}
          </Link>
          <p className="mt-2 text-sm text-muted-foreground">{t("createAccountSubtitle")}</p>
        </div>

        <OAuthButtons providers={getEnabledOAuthProviders()} callbackURL="/dashboard" />

        {siteConfig.auth.enabledProviders.includes("email") && (
          <>
            {getEnabledOAuthProviders().length > 0 && (
              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t" />
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-background px-2 text-muted-foreground">
                    {t("orContinueWith")}
                  </span>
                </div>
              </div>
            )}
            <SignUpForm emailVerificationEnabled={isEmailVerificationEnabled()} />
          </>
        )}

        <p className="text-center text-sm text-muted-foreground">
          {t("hasAccount")}{" "}
          <Link href="/sign-in" className="underline underline-offset-4 hover:text-primary">
            {t("signIn")}
          </Link>
        </p>
      </div>
    </div>
  );
}
