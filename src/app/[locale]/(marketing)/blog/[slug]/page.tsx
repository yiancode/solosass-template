import { Calendar, ChevronLeft, Clock, Tag } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { MdxContent } from "@/components/blog/mdx-content";
import { PostCard } from "@/components/blog/post-card";
import { Toc } from "@/components/blog/toc";
import { ArticleJsonLd, BreadcrumbJsonLd } from "@/components/seo/json-ld";
import { siteConfig } from "@/config/site.config";
import { formatReadingTime, getPostBySlug, getPostsByLocale, getRelatedPosts } from "@/lib/blog";
import { existingAlternates, localizedUrl } from "@/lib/seo";

interface PostPageProps {
  params: Promise<{ locale: string; slug: string }>;
}

export async function generateMetadata({ params }: PostPageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  const post = getPostBySlug(slug, locale);
  if (!post) return {};

  return {
    title: post.title,
    description: post.description,
    openGraph: {
      title: post.title,
      description: post.description,
      type: "article",
      url: localizedUrl(`/blog/${slug}`, locale),
      locale: locale === "zh" ? "zh_CN" : "en_US",
      publishedTime: post.date,
      authors: [post.author],
      tags: post.tags,
      images: [{ url: post.image || siteConfig.ogImage, width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title: post.title,
      description: post.description,
      images: [{ url: post.image || siteConfig.ogImage, width: 1200, height: 630 }],
    },
    alternates: {
      ...existingAlternates(`/blog/${slug}`, locale, (l) => Boolean(getPostBySlug(slug, l))),
    },
  };
}

export async function generateStaticParams() {
  const locales = ["en", "zh"];
  const params: { locale: string; slug: string }[] = [];
  for (const locale of locales) {
    const posts = getPostsByLocale(locale);
    for (const post of posts) {
      params.push({ locale, slug: post.slugAsParams });
    }
  }
  return params;
}

export default async function PostPage({ params }: PostPageProps) {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale, namespace: "blog" });
  const post = getPostBySlug(slug, locale);

  if (!post) notFound();

  const related = getRelatedPosts(post, 3);
  const prefix = locale === "en" ? "" : `/${locale}`;

  const formattedDate = new Date(post.date).toLocaleDateString(
    locale === "zh" ? "zh-CN" : "en-US",
    { year: "numeric", month: "long", day: "numeric" }
  );

  const url = localizedUrl(`/blog/${slug}`, locale);

  return (
    <>
      <ArticleJsonLd
        url={url}
        title={post.title}
        description={post.description}
        locale={locale}
        datePublished={post.date}
        author={post.author}
        image={post.image}
      />
      <BreadcrumbJsonLd
        items={[
          { name: siteConfig.name, url: localizedUrl("", locale) },
          { name: t("title"), url: localizedUrl("/blog", locale) },
          { name: post.title, url },
        ]}
      />
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <Link
          href={`${prefix}/blog`}
          className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="h-4 w-4" />
          {t("backToBlog")}
        </Link>

        <div className="grid gap-10 lg:grid-cols-[1fr_240px]">
          <article className="min-w-0">
            <header className="mb-8">
              {post.category && (
                <Link
                  href={`${prefix}/blog/categories/${encodeURIComponent(post.category)}`}
                  className="mb-2 inline-block rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary hover:bg-primary/20"
                >
                  {post.category}
                </Link>
              )}
              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{post.title}</h1>
              <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Calendar className="h-4 w-4" />
                  {formattedDate}
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="h-4 w-4" />
                  {formatReadingTime(post.metadata.readingTime, locale)}
                </span>
                <span>{post.author}</span>
              </div>
              {post.tags.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {post.tags.map((tag) => (
                    <Link
                      key={tag}
                      href={`${prefix}/blog/tags/${encodeURIComponent(tag)}`}
                      className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-0.5 text-xs text-muted-foreground hover:bg-muted"
                    >
                      <Tag className="h-3 w-3" />
                      {tag}
                    </Link>
                  ))}
                </div>
              )}
            </header>

            <div className="prose-custom">
              <MdxContent code={post.body} />
            </div>
          </article>

          <aside className="hidden lg:block">
            <div className="sticky top-20">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {locale === "zh" ? "目录" : "On this page"}
              </h2>
              <Toc items={post.toc} />
            </div>
          </aside>
        </div>

        {related.length > 0 && (
          <section className="mt-16 border-t border-border pt-10">
            <h2 className="mb-6 text-xl font-semibold">{t("relatedPosts")}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((r) => (
                <PostCard
                  key={r.slug}
                  slug={r.slugAsParams}
                  title={r.title}
                  description={r.description}
                  date={r.date}
                  tags={r.tags}
                  readingTime={r.metadata.readingTime}
                  locale={locale}
                  compact
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
