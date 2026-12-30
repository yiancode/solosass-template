import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { Link } from "@/i18n/navigation";

export const metadata: Metadata = { title: "Reset Password" };

export default async function ResetPasswordPage() {
  const t = await getTranslations("resetPassword");

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center">
          <h1 className="text-2xl font-bold">{t("title")}</h1>
          <p className="text-muted-foreground mt-2 text-sm">{t("subtitle")}</p>
        </div>
        <Suspense
          fallback={
            <div className="h-32 flex items-center justify-center text-muted-foreground text-sm">
              {t("loading")}
            </div>
          }
        >
          <ResetPasswordForm />
        </Suspense>
        <p className="text-center text-sm text-muted-foreground">
          <Link href="/sign-in" className="text-foreground underline-offset-4 hover:underline">
            {t("backToSignIn")}
          </Link>
        </p>
      </div>
    </div>
  );
}
