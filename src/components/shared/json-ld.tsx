import { siteConfig } from "@/config/site.config";

interface JsonLdProps {
  type?: "WebApplication" | "Organization" | "WebSite";
}

export function JsonLd({ type = "WebApplication" }: JsonLdProps) {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://solosass.com";

  const schemas: Record<string, object> = {
    WebApplication: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: siteConfig.name,
      description: siteConfig.description,
      url: baseUrl,
      applicationCategory: "SaaS",
      operatingSystem: "Any",
      offers: siteConfig.plans
        .filter((p) => p.monthlyPrice > 0)
        .map((plan) => ({
          "@type": "Offer",
          name: plan.name,
          price: plan.monthlyPrice,
          priceCurrency: "USD",
          priceSpecification: {
            "@type": "UnitPriceSpecification",
            price: plan.monthlyPrice,
            priceCurrency: "USD",
            unitText: "MONTH",
          },
        })),
    },
    Organization: {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: siteConfig.name,
      url: baseUrl,
      logo: `${baseUrl}/favicon.png`,
      description: siteConfig.description,
      sameAs: [siteConfig.social.github, siteConfig.social.twitter].filter(Boolean),
    },
    WebSite: {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: siteConfig.name,
      url: baseUrl,
      description: siteConfig.description,
      potentialAction: {
        "@type": "SearchAction",
        target: `${baseUrl}/search?q={search_term_string}`,
        "query-input": "required name=search_term_string",
      },
    },
  };

  const jsonLdText = JSON.stringify(schemas[type] || schemas.WebApplication).replace(
    /</g,
    "\\u003c"
  );

  return <script type="application/ld+json">{jsonLdText}</script>;
}
