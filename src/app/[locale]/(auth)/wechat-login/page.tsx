import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthFrame } from "@/components/auth/auth-panel";
import { WechatQRCode } from "@/components/auth/wechat-qrcode";
import { Link } from "@/i18n/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("wechatLoginSubtitle") };
}

export default async function WechatLoginPage() {
  const t = await getTranslations("auth");

  return (
    <AuthFrame>
      <h1 className="text-2xl font-semibold tracking-tight text-center">
        {t("wechatLoginSubtitle")}
      </h1>
      <WechatQRCode />

      <p className="text-center text-sm text-muted-foreground">
        <Link href="/sign-in" className="underline underline-offset-4 hover:text-primary">
          {t("wechatOtherMethods")}
        </Link>
      </p>
    </AuthFrame>
  );
}
