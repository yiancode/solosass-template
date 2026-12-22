import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { MdxContent } from "@/components/blog/mdx-content";
import { Toc } from "@/components/blog/toc";
import { DocsSidebar } from "@/components/docs/sidebar";
import { ArticleJsonLd, BreadcrumbJsonLd } from "@/components/seo/json-ld";
import { siteConfig } from "@/config/site.config";
import { getAdjacentDocs, getDocBySlug, getDocSections, getDocsByLocale } from "@/lib/docs";
import { existingAlternates, localizedUrl } from "@/lib/seo";

interface DocPageProps {
  params: Promise<{ locale: string; slug: string }>;
}

export async function generateMetadata({ params }: DocPageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  const doc = getDocBySlug(slug, locale);
  if (!doc) return {};

  return {
    title: `${doc.title} - Docs`,
    description: doc.description,
    openGraph: {
      type: "article",
      title: doc.title,
      description: doc.description,
      url: localizedUrl(`/docs/${slug}`, locale),
      locale: locale === "zh" ? "zh_CN" : "en_US",
      images: [{ url: siteConfig.ogImage, width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title: doc.title,
      description: doc.description,
      images: [siteConfig.ogImage],
    },
    alternates: {
      ...existingAlternates(`/docs/${slug}`, locale, (l) => Boolean(getDocBySlug(slug, l))),
    },
  };
}

export async function generateStaticParams() {
  const locales = ["en", "zh"];
  const params: { locale: string; slug: string }[] = [];
  for (const locale of locales) {
    const allDocs = getDocsByLocale(locale);
    for (const doc of allDocs) {
      params.push({ locale, slug: doc.slugAsParams });
    }
  }
  return params;
}

export default async function DocPage({ params }: DocPageProps) {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale, namespace: "docs" });
  const doc = getDocBySlug(slug, locale);

  if (!doc) notFound();

  const sections = getDocSections(locale);
  const { prev, next } = getAdjacentDocs(slug, locale);
  const prefix = locale === "en" ? "" : `/${locale}`;
  const url = localizedUrl(`/docs/${slug}`, locale);

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <ArticleJsonLd
        type="TechArticle"
        url={url}
        title={doc.title}
        description={doc.description}
        locale={locale}
      />
      <BreadcrumbJsonLd
        items={[
          { name: siteConfig.name, url: localizedUrl("", locale) },
          { name: t("title"), url: localizedUrl("/docs", locale) },
          { name: doc.title, url },
        ]}
      />
      <div className="flex gap-10">
        <DocsSidebar
          sections={sections.map((s) => ({
            title: s.title,
            docs: s.docs.map((d) => ({ slugAsParams: d.slugAsParams, title: d.title })),
          }))}
          locale={locale}
        />

        <article className="min-w-0 flex-1">
          <header className="mb-8">
            <p className="mb-2 text-sm font-medium text-primary">{doc.section}</p>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{doc.title}</h1>
            {doc.description && (
              <p className="mt-2 text-lg text-muted-foreground">{doc.description}</p>
            )}
          </header>

          <div className="prose-custom">
            <MdxContent code={doc.body} />
          </div>

          <nav className="mt-12 flex items-center justify-between border-t pt-6">
            {prev ? (
              <Link
                href={`${prefix}/docs/${prev.slugAsParams}`}
                className="group flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
              >
                <ChevronLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />
                <div>
                  <div className="text-xs text-muted-foreground">{t("prev")}</div>
                  <div className="font-medium text-foreground">{prev.title}</div>
                </div>
              </Link>
            ) : (
              <div />
            )}
            {next ? (
              <Link
                href={`${prefix}/docs/${next.slugAsParams}`}
                className="group flex items-center gap-1 text-right text-sm text-muted-foreground hover:text-foreground"
              >
                <div>
                  <div className="text-xs text-muted-foreground">{t("next")}</div>
                  <div className="font-medium text-foreground">{next.title}</div>
                </div>
                <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
            ) : (
              <div />
            )}
          </nav>
        </article>

        <aside className="hidden w-48 shrink-0 xl:block">
          <div className="sticky top-20">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t("onThisPage")}
            </h2>
            <Toc items={doc.toc} />
          </div>
        </aside>
      </div>
    </div>
  );
}
