import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthFrame } from "@/components/auth/auth-panel";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { Link } from "@/i18n/navigation";
import { isEmailVerificationEnabled } from "@/lib/auth/providers";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("forgotPassword");
  return { title: t("title") };
}

export default async function ForgotPasswordPage() {
  const t = await getTranslations("forgotPassword");
  const tAuth = await getTranslations("auth");

  return (
    <AuthFrame>
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground mt-2 text-sm">{t("subtitle")}</p>
      </div>
      {isEmailVerificationEnabled() ? (
        <ForgotPasswordForm />
      ) : (
        <p className="text-center text-sm text-muted-foreground">{t("unavailable")}</p>
      )}
      <p className="text-center text-sm text-muted-foreground">
        {tAuth("hasAccount")}{" "}
        <Link href="/sign-in" className="text-brand font-medium underline-offset-4 hover:underline">
          {tAuth("signIn")}
        </Link>
      </p>
    </AuthFrame>
  );
}
