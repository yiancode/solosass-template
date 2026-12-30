import { getTranslations } from "next-intl/server";
import { AuthPanel } from "@/components/auth/auth-panel";
import { SignInForm } from "@/components/auth/sign-in-form";
import { isEmailVerificationEnabled } from "@/lib/auth/providers";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("auth");
  return { title: t("signIn") };
}

export default function Page() {
  return (
    <AuthPanel mode="signIn">
      <SignInForm canResetPassword={isEmailVerificationEnabled()} />
    </AuthPanel>
  );
}
