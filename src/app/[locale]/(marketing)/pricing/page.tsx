import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { Pricing } from "@/components/landing/pricing";
import { BreadcrumbJsonLd } from "@/components/seo/json-ld";
import { siteConfig } from "@/config/site.config";
import { localizedAlternates, localizedUrl } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const zh = locale === "zh";
  const title = zh ? "定价" : "Pricing";
  const description = zh ? `${siteConfig.name} 价格方案` : `${siteConfig.name} pricing plans`;
  return {
    title,
    description,
    alternates: localizedAlternates("/pricing", locale),
    openGraph: {
      title,
      description,
      url: localizedUrl("/pricing", locale),
      locale: zh ? "zh_CN" : "en_US",
      images: [{ url: "/og.png", width: 1200, height: 630 }],
    },
    twitter: { card: "summary_large_image", title, description, images: ["/og.png"] },
  };
}

export default async function PricingPage() {
  const locale = await getLocale();
  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: siteConfig.name, url: localizedUrl("", locale) },
          { name: locale === "zh" ? "定价" : "Pricing", url: localizedUrl("/pricing", locale) },
        ]}
      />
      <Pricing
        standalone
        showProPass={Boolean(
          siteConfig.plans.find((p) => p.key === "pro")?.creemProPassProductIds?.monthly ||
            siteConfig.plans.find((p) => p.key === "pro")?.creemProPassProductIds?.yearly
        )}
      />
    </>
  );
}
