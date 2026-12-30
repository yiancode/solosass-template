import { getTranslations } from "next-intl/server";
import { Brand } from "@/components/shared/brand";
import { siteConfig } from "@/config/site.config";
import { Link } from "@/i18n/navigation";
import { getEnabledOAuthProviders } from "@/lib/auth/providers";
import { OAuthButtons } from "./oauth-buttons";

export async function AuthPanel({
  mode,
  children,
}: {
  mode: "signIn" | "signUp";
  children: React.ReactNode;
}) {
  const t = await getTranslations("auth");
  const providers = getEnabledOAuthProviders();
  const signIn = mode === "signIn";

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-muted/35 px-5 py-10">
      <div className="w-full max-w-[27rem] space-y-6">
        <div className="text-center">
          <Brand compact />
        </div>
        <div className="space-y-6 sm:rounded-2xl sm:border sm:bg-card sm:p-8 sm:shadow-xs">
          <h1 className="text-center text-2xl font-semibold tracking-tight">
            {t(signIn ? "signInContinue" : "createAccountSubtitle")}
          </h1>
          {providers.length > 0 && <OAuthButtons providers={providers} callbackURL="/dashboard" />}
          {siteConfig.auth.enabledProviders.includes("email") && (
            <>
              {providers.length > 0 && (
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="flex-1 border-t" />
                  {t("orContinueWith")}
                  <span className="flex-1 border-t" />
                </div>
              )}
              {children}
            </>
          )}
        </div>
        <p className="text-center text-sm text-muted-foreground">
          {t(signIn ? "noAccount" : "hasAccount")}{" "}
          <Link
            href={signIn ? "/sign-up" : "/sign-in"}
            className="py-2 font-medium text-brand underline-offset-4 hover:underline"
          >
            {t(signIn ? "signUp" : "signIn")}
          </Link>
        </p>
      </div>
    </main>
  );
}
