import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AuthFrame } from "@/components/auth/auth-panel";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { Link } from "@/i18n/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("resetPassword");
  return { title: t("title") };
}

export default async function ResetPasswordPage() {
  const t = await getTranslations("resetPassword");

  return (
    <AuthFrame>
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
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
        <Link href="/sign-in" className="text-brand font-medium underline-offset-4 hover:underline">
          {t("backToSignIn")}
        </Link>
      </p>
    </AuthFrame>
  );
}
