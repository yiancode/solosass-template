import { siteConfig } from "@/config/site.config";
import { routing } from "@/i18n/routing";

export type Locale = (typeof routing.locales)[number];

/** Absolute URL of a page; the default locale has no prefix. */
export function localizedUrl(path: string, locale: string): string {
  const prefix = locale === routing.defaultLocale ? "" : `/${locale}`;
  return `${siteConfig.url}${prefix}${path}`;
}

/** Canonical and hreflang metadata for a page that exists in every locale. */
export function localizedAlternates(
  path: string,
  locale: string
): { canonical: string; languages: Record<string, string> } {
  return {
    canonical: localizedUrl(path, locale),
    languages: {
      ...Object.fromEntries(routing.locales.map((item) => [item, localizedUrl(path, item)])),
      "x-default": localizedUrl(path, routing.defaultLocale),
    },
  };
}

export function existingAlternates(
  path: string,
  locale: string,
  exists: (locale: string) => boolean
) {
  const languages = Object.fromEntries(
    routing.locales.filter(exists).map((item) => [item, localizedUrl(path, item)])
  );
  return {
    canonical: localizedUrl(path, locale),
    languages: {
      ...languages,
      "x-default": languages.en ?? localizedUrl(path, routing.defaultLocale),
    },
  };
}

/** JSON for an inline script: `<` is escaped so content cannot close the script element. */
export function serializeJsonLd(data: object): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
