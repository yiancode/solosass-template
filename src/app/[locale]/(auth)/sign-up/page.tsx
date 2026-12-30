import { getTranslations } from "next-intl/server";
import { AuthPanel } from "@/components/auth/auth-panel";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { isEmailVerificationEnabled } from "@/lib/auth/providers";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("auth");
  return { title: t("signUp") };
}

export default function Page() {
  return (
    <AuthPanel mode="signUp">
      <SignUpForm emailVerificationEnabled={isEmailVerificationEnabled()} />
    </AuthPanel>
  );
}
