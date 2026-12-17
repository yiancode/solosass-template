import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site.config";
import { routing } from "@/i18n/routing";

/** Search and AI crawlers that are welcome on public pages. Remove one to opt out. */
const CRAWLERS = [
  "Googlebot",
  "Bingbot",
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
  "Google-Extended",
];

const PRIVATE_PATHS = ["/admin", "/ai/", "/dashboard", "/settings", "/invite/"];

export default function robots(): MetadataRoute.Robots {
  const disallow = [
    "/api/",
    ...PRIVATE_PATHS,
    ...routing.locales
      .filter((locale) => locale !== routing.defaultLocale)
      .flatMap((locale) => PRIVATE_PATHS.map((path) => `/${locale}${path}`)),
  ];
  // A crawler obeys only the most specific group that names it, so both need the full rules.
  const rules = { allow: ["/", "/api/og"], disallow };

  return {
    rules: [
      { userAgent: "*", ...rules },
      { userAgent: CRAWLERS, ...rules },
    ],
    sitemap: `${siteConfig.url}/sitemap.xml`,
  };
}
