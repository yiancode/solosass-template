import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { BreadcrumbJsonLd, FaqJsonLd } from "@/components/seo/json-ld";
import { Button } from "@/components/ui/button";
import { getPublishedUseCases, getUseCase } from "@/config/pseo.config";
import { siteConfig } from "@/config/site.config";
import { routing } from "@/i18n/routing";
import { type Locale, localizedAlternates, localizedUrl } from "@/lib/seo";

interface UseCasePageProps {
  params: Promise<{ locale: Locale; slug: string }>;
}

export function generateStaticParams() {
  return routing.locales.flatMap((locale) =>
    getPublishedUseCases().map(({ slug }) => ({ locale, slug }))
  );
}

export async function generateMetadata({ params }: UseCasePageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  const content = getUseCase(slug)?.content[locale];
  if (!content) return {};
  return {
    title: content.title,
    description: content.description,
    alternates: localizedAlternates(`/use-cases/${slug}`, locale),
    openGraph: {
      title: content.title,
      description: content.description,
      url: localizedUrl(`/use-cases/${slug}`, locale),
      images: [siteConfig.ogImage],
      type: "website",
      locale: locale === "zh" ? "zh_CN" : "en_US",
    },
  };
}

export default async function UseCasePage({ params }: UseCasePageProps) {
  const { locale, slug } = await params;
  const content = getUseCase(slug)?.content[locale];
  if (!content) notFound();

  const t = await getTranslations({ locale, namespace: "useCases" });
  const prefix = locale === "en" ? "" : `/${locale}`;

  return (
    <article className="mx-auto max-w-3xl px-4 py-16">
      <BreadcrumbJsonLd
        items={[
          { name: siteConfig.name, url: localizedUrl("", locale) },
          { name: t("title"), url: localizedUrl("/use-cases", locale) },
          { name: content.title, url: localizedUrl(`/use-cases/${slug}`, locale) },
        ]}
      />
      <FaqJsonLd items={content.faq} />

      <Link
        href={`${prefix}/use-cases`}
        className="text-sm text-muted-foreground hover:text-foreground"
      >
        {t("title")}
      </Link>
      <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">{content.title}</h1>
      <p className="mt-4 text-lg text-muted-foreground">{content.intro}</p>

      <section className="mt-12">
        <h2 className="text-2xl font-semibold">{t("benefits")}</h2>
        <dl className="mt-6 space-y-6">
          {content.benefits.map((benefit) => (
            <div key={benefit.title}>
              <dt className="font-medium">{benefit.title}</dt>
              <dd className="mt-1 text-muted-foreground">{benefit.description}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-semibold">{t("steps")}</h2>
        <ol className="mt-6 list-decimal space-y-3 pl-5 text-muted-foreground">
          {content.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-semibold">{t("faq")}</h2>
        <dl className="mt-6 space-y-6">
          {content.faq.map((item) => (
            <div key={item.question}>
              <dt className="font-medium">{item.question}</dt>
              <dd className="mt-1 text-muted-foreground">{item.answer}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="mt-12 flex flex-wrap gap-3">
        <Button asChild>
          <Link href={`${prefix}/sign-up`}>{t("cta")}</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href={`${prefix}/docs`}>{t("readDocs")}</Link>
        </Button>
      </div>
    </article>
  );
}
