import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { Link } from "@/i18n/navigation";
import { isEmailVerificationEnabled } from "@/lib/auth/providers";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Forgot Password" };

export default async function ForgotPasswordPage() {
  const t = await getTranslations("forgotPassword");
  const tAuth = await getTranslations("auth");

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center">
          <h1 className="text-2xl font-bold">{t("title")}</h1>
          <p className="text-muted-foreground mt-2 text-sm">{t("subtitle")}</p>
        </div>
        {isEmailVerificationEnabled() ? (
          <ForgotPasswordForm />
        ) : (
          <p className="text-center text-sm text-muted-foreground">{t("unavailable")}</p>
        )}
        <p className="text-center text-sm text-muted-foreground">
          {tAuth("hasAccount")}{" "}
          <Link href="/sign-in" className="text-foreground underline-offset-4 hover:underline">
            {tAuth("signIn")}
          </Link>
        </p>
      </div>
    </div>
  );
}
