import { getTranslations } from "next-intl/server";
import { Brand } from "@/components/shared/brand";
import { LanguageToggle } from "@/components/shared/language-toggle";
import { ThemeToggle } from "@/components/shared/theme-toggle";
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
    <AuthFrame>
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">
          {t(signIn ? "welcomeBack" : "createAccountSubtitle")}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {signIn ? t("loginDesc") : t("joinDesc", { count: siteConfig.auth.newUserCredits })}
        </p>
      </div>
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
      <p className="text-center text-sm text-muted-foreground">
        {t(signIn ? "noAccount" : "hasAccount")}{" "}
        <Link
          href={signIn ? "/sign-up" : "/sign-in"}
          className="py-2 font-medium text-brand underline-offset-4 hover:underline"
        >
          {t(signIn ? "signUp" : "signIn")}
        </Link>
      </p>
    </AuthFrame>
  );
}

export function AuthFrame({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh bg-background lg:grid-cols-2">
      <div className="flex min-w-0 flex-col">
        <div className="flex items-center justify-between px-5 py-5 sm:px-10 sm:py-8">
          <Brand />
          <div className="flex text-muted-foreground">
            <LanguageToggle />
            <ThemeToggle />
          </div>
        </div>
        <div className="mx-auto flex w-full max-w-[28rem] flex-1 flex-col justify-center gap-6 px-6 pb-20 pt-8">
          {children}
        </div>
      </div>
      <div
        className="hidden bg-[url(/landing/ascent.webp)] bg-cover bg-[65%_center] lg:m-4 lg:block lg:rounded-2xl dark:bg-[url(/landing/night.webp)] dark:bg-right"
        aria-hidden="true"
      />
    </main>
  );
}
