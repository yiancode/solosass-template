import type { MetadataRoute } from "next";
import { getPublishedUseCases } from "@/config/pseo.config";
import { routing } from "@/i18n/routing";
import { getPostsByLocale } from "@/lib/blog";
import { getDocsByLocale } from "@/lib/docs";
import { localizedAlternates, localizedUrl } from "@/lib/seo";

type Entry = MetadataRoute.Sitemap[number];

/** One entry per locale, cross-linked with hreflang alternates. */
function everyLocale(path: string, options: Pick<Entry, "changeFrequency" | "priority">): Entry[] {
  return routing.locales.map((locale) => ({
    url: localizedUrl(path, locale),
    alternates: { languages: localizedAlternates(path, locale).languages },
    ...options,
  }));
}

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    ...everyLocale("", { changeFrequency: "weekly", priority: 1 }),
    ...["/pricing", "/docs", "/blog", "/use-cases"].flatMap((path) =>
      everyLocale(path, { changeFrequency: "weekly", priority: 0.8 })
    ),
    ...getPublishedUseCases().flatMap((useCase) =>
      everyLocale(`/use-cases/${useCase.slug}`, { changeFrequency: "monthly", priority: 0.7 })
    ),
    // Docs and posts may exist in only one language, so they are listed as written.
    ...routing.locales.flatMap((locale) => [
      ...getDocsByLocale(locale).map((doc) => ({
        url: localizedUrl(`/docs/${doc.slugAsParams}`, locale),
        changeFrequency: "monthly" as const,
        priority: 0.7,
      })),
      ...getPostsByLocale(locale).map((post) => ({
        url: localizedUrl(`/blog/${post.slugAsParams}`, locale),
        lastModified: new Date(post.date),
        changeFrequency: "monthly" as const,
        priority: 0.6,
      })),
    ]),
  ];
}
