import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { WechatQRCode } from "@/components/auth/wechat-qrcode";
import { siteConfig } from "@/config/site.config";

export const metadata: Metadata = {
  title: "WeChat Login",
};

export default async function WechatLoginPage() {
  const t = await getTranslations("auth");

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center">
          <Link href="/" className="inline-block text-2xl font-bold tracking-tight">
            {siteConfig.name}
          </Link>
          <p className="mt-2 text-sm text-muted-foreground">{t("wechatLoginSubtitle")}</p>
        </div>

        <WechatQRCode />

        <p className="text-center text-sm text-muted-foreground">
          <Link href="/sign-in" className="underline underline-offset-4 hover:text-primary">
            {t("wechatOtherMethods")}
          </Link>
        </p>
      </div>
    </div>
  );
}
