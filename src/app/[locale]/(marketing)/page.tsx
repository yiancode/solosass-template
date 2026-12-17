import type { Metadata } from "next";
import { CTA } from "@/components/landing/cta";
import { FAQ } from "@/components/landing/faq";
import { Features } from "@/components/landing/features";
import { Hero } from "@/components/landing/hero";
import { LogoCloud } from "@/components/landing/logo-cloud";
import { Pricing } from "@/components/landing/pricing";
import { Testimonials } from "@/components/landing/testimonials";
import { FaqJsonLd, OrganizationJsonLd, SoftwareApplicationJsonLd } from "@/components/seo/json-ld";
import { siteConfig } from "@/config/site.config";

export const metadata: Metadata = {
  title: siteConfig.name,
  description: siteConfig.description,
  openGraph: {
    title: siteConfig.name,
    description: siteConfig.description,
    type: "website",
    images: [{ url: "/og.png", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: siteConfig.name,
    description: siteConfig.description,
    images: ["/og.png"],
  },
};

export default function HomePage() {
  return (
    <>
      <SoftwareApplicationJsonLd />
      <OrganizationJsonLd />
      <FaqJsonLd items={siteConfig.landing.faq} />
      <Hero />
      <LogoCloud />
      <Features />
      <Pricing />
      <Testimonials />
      <FAQ />
      <CTA />
    </>
  );
}
