import { execFileSync } from "node:child_process";
import type { MetadataRoute } from "next";
import { getPublishedUseCases } from "@/config/pseo.config";
import { routing } from "@/i18n/routing";
import { getPostsByLocale } from "@/lib/blog";
import { getDocsByLocale } from "@/lib/docs";
import { localizedAlternates, localizedUrl } from "@/lib/seo";

type Entry = MetadataRoute.Sitemap[number];
function gitDate(file: string): Date | undefined {
  try {
    const value = execFileSync("git", ["log", "-1", "--format=%cI", "--", file], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"], // Docker builds omit .git and use the fallback below.
    }).trim();
    if (!value) return undefined;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date;
  } catch {
    return undefined;
  }
}
function latestGitDate(files: string[]): Date | undefined {
  const dates = files.map(gitDate).filter((date): date is Date => Boolean(date));
  return dates.sort((a, b) => b.getTime() - a.getTime())[0];
}
function localeDocsDate(locale: string) {
  return latestGitDate(
    getDocsByLocale(locale).map((doc) => `content/docs/${doc.slugAsParams}.${locale}.mdx`)
  );
}

/** One entry per locale, cross-linked with hreflang alternates. */
function everyLocale(
  path: string,
  options: Pick<Entry, "changeFrequency" | "priority" | "lastModified">
): Entry[] {
  return routing.locales.map((locale) => ({
    url: localizedUrl(path, locale),
    alternates: { languages: localizedAlternates(path, locale).languages },
    ...options,
  }));
}

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    ...routing.locales.flatMap((locale) => [
      {
        url: localizedUrl("", locale),
        lastModified: gitDate(`src/app/[locale]/(marketing)/page.tsx`),
        alternates: { languages: localizedAlternates("", locale).languages },
        changeFrequency: "weekly" as const,
        priority: 1,
      },
    ]),
    ...routing.locales.flatMap((locale) => [
      {
        url: localizedUrl("/pricing", locale),
        lastModified: gitDate("src/app/[locale]/(marketing)/pricing/page.tsx"),
        alternates: { languages: localizedAlternates("/pricing", locale).languages },
        changeFrequency: "weekly" as const,
        priority: 0.8,
      },
      {
        url: localizedUrl("/docs", locale),
        lastModified: localeDocsDate(locale),
        alternates: { languages: localizedAlternates("/docs", locale).languages },
        changeFrequency: "weekly" as const,
        priority: 0.8,
      },
      {
        url: localizedUrl("/blog", locale),
        lastModified: getPostsByLocale(locale)
          .map((p) => new Date(p.date))
          .sort((a, b) => b.getTime() - a.getTime())[0],
        alternates: { languages: localizedAlternates("/blog", locale).languages },
        changeFrequency: "weekly" as const,
        priority: 0.8,
      },
      {
        url: localizedUrl("/use-cases", locale),
        lastModified: gitDate("src/config/pseo.config.ts"),
        alternates: { languages: localizedAlternates("/use-cases", locale).languages },
        changeFrequency: "weekly" as const,
        priority: 0.8,
      },
    ]),
    ...getPublishedUseCases().flatMap((useCase) =>
      everyLocale(`/use-cases/${useCase.slug}`, {
        changeFrequency: "monthly",
        priority: 0.7,
        lastModified: gitDate("src/config/pseo.config.ts"),
      })
    ),
    // Docs and posts may exist in only one language, so they are listed as written.
    ...routing.locales.flatMap((locale) => [
      ...getDocsByLocale(locale).map((doc) => ({
        url: localizedUrl(`/docs/${doc.slugAsParams}`, locale),
        alternates: {
          languages: {
            ...routing.locales
              .filter((l) =>
                Boolean(getDocsByLocale(l).find((d) => d.slugAsParams === doc.slugAsParams))
              )
              .reduce<Record<string, string>>((a, l) => {
                a[l] = localizedUrl(`/docs/${doc.slugAsParams}`, l);
                return a;
              }, {}),
            "x-default": localizedUrl(`/docs/${doc.slugAsParams}`, "en"),
          },
        },
        changeFrequency: "monthly" as const,
        priority: 0.7,
        lastModified: gitDate(`content/docs/${doc.slugAsParams}.${locale}.mdx`),
      })),
      ...getPostsByLocale(locale).map((post) => ({
        url: localizedUrl(`/blog/${post.slugAsParams}`, locale),
        alternates: {
          languages: {
            ...routing.locales
              .filter((l) =>
                Boolean(getPostsByLocale(l).find((p) => p.slugAsParams === post.slugAsParams))
              )
              .reduce<Record<string, string>>((a, l) => {
                a[l] = localizedUrl(`/blog/${post.slugAsParams}`, l);
                return a;
              }, {}),
            "x-default": localizedUrl(`/blog/${post.slugAsParams}`, "en"),
          },
        },
        lastModified: new Date(post.date),
        changeFrequency: "monthly" as const,
        priority: 0.6,
      })),
    ]),
  ];
}
