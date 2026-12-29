import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { CTA } from "@/components/landing/cta";
import { FAQ } from "@/components/landing/faq";
import { Features } from "@/components/landing/features";
import { Hero } from "@/components/landing/hero";
import { LogoCloud } from "@/components/landing/logo-cloud";
import { Pricing } from "@/components/landing/pricing";
import { OrganizationJsonLd, SoftwareApplicationJsonLd } from "@/components/seo/json-ld";
import { siteConfig } from "@/config/site.config";
import { localizedAlternates, localizedUrl } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("landing");
  const locale = await getLocale();
  const title = t("metaTitle");
  const description = t("heroSubtitle");
  const socialTitle = `${siteConfig.name} — ${title}`;

  return {
    title,
    description,
    alternates: {
      ...localizedAlternates("", locale),
      types: { "application/rss+xml": `${siteConfig.url}/feed.xml` },
    },
    openGraph: {
      title: socialTitle,
      description,
      type: "website",
      locale: locale === "zh" ? "zh_CN" : "en_US",
      images: [{ url: siteConfig.ogImage, width: 1200, height: 630, alt: socialTitle }],
      url: localizedUrl("", locale),
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description,
      images: [siteConfig.ogImage],
    },
  };
}

export default async function HomePage() {
  const locale = await getLocale();
  return (
    <>
      <SoftwareApplicationJsonLd locale={locale} />
      <OrganizationJsonLd locale={locale} />
      <Hero />
      <LogoCloud />
      <Features />
      <Pricing
        showProPass={Boolean(
          siteConfig.plans.find((p) => p.key === "pro")?.creemProPassProductIds?.monthly ||
            siteConfig.plans.find((p) => p.key === "pro")?.creemProPassProductIds?.yearly
        )}
      />
      <FAQ />
      <CTA />
    </>
  );
}
