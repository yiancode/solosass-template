import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Pagination } from "@/components/blog/pagination";
import { PostCard } from "@/components/blog/post-card";
import { TagList } from "@/components/blog/tag-list";
import { siteConfig } from "@/config/site.config";
import { getAllTags, getPostsByLocale, paginatePosts } from "@/lib/blog";
import { localizedAlternates, localizedUrl } from "@/lib/seo";

interface BlogPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ page?: string }>;
}

export async function generateMetadata({ params }: BlogPageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "blog" });

  return {
    title: t("title"),
    description: t("description"),
    alternates: localizedAlternates("/blog", locale),
    openGraph: {
      title: t("title"),
      description: t("description"),
      url: localizedUrl("/blog", locale),
      locale: locale === "zh" ? "zh_CN" : "en_US",
      images: [{ url: siteConfig.ogImage, width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title: t("title"),
      description: t("description"),
      images: [{ url: siteConfig.ogImage, width: 1200, height: 630 }],
    },
  };
}

export default async function BlogPage({ params, searchParams }: BlogPageProps) {
  const { locale } = await params;
  const { page } = await searchParams;
  const t = await getTranslations({ locale, namespace: "blog" });

  const allPosts = getPostsByLocale(locale);
  const tags = getAllTags(locale);
  const { items: posts, currentPage, totalPages } = paginatePosts(allPosts, Number(page) || 1);

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <header className="mb-10">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{t("title")}</h1>
        <p className="mt-2 text-lg text-muted-foreground">{t("description")}</p>
      </header>

      <div className="grid gap-10 lg:grid-cols-[1fr_280px]">
        <div>
          {posts.length === 0 ? (
            <p className="text-muted-foreground">{t("noPosts")}</p>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2">
              {posts.map((post) => (
                <PostCard
                  key={post.slug}
                  slug={post.slugAsParams}
                  title={post.title}
                  description={post.description}
                  date={post.date}
                  image={post.image}
                  category={post.category}
                  tags={post.tags}
                  readingTime={post.metadata.readingTime}
                  locale={locale}
                />
              ))}
            </div>
          )}
          <Pagination currentPage={currentPage} totalPages={totalPages} />
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-20">
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              {t("tags")}
            </h2>
            <TagList tags={tags} locale={locale} />
          </div>
        </aside>
      </div>
    </div>
  );
}
