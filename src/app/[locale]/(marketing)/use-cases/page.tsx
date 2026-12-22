import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getPublishedUseCases } from "@/config/pseo.config";
import { type Locale, localizedAlternates, localizedUrl } from "@/lib/seo";

interface UseCasesPageProps {
  params: Promise<{ locale: Locale }>;
}

export async function generateMetadata({ params }: UseCasesPageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "useCases" });
  return {
    title: t("title"),
    description: t("subtitle"),
    alternates: localizedAlternates("/use-cases", locale),
    openGraph: {
      title: t("title"),
      description: t("subtitle"),
      url: localizedUrl("/use-cases", locale),
      locale: locale === "zh" ? "zh_CN" : "en_US",
      images: [{ url: "/og.png", width: 1200, height: 630 }],
    },
  };
}

export default async function UseCasesPage({ params }: UseCasesPageProps) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "useCases" });
  const prefix = locale === "en" ? "" : `/${locale}`;

  return (
    <div className="mx-auto max-w-5xl px-4 py-16">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{t("title")}</h1>
      <p className="mt-3 text-lg text-muted-foreground">{t("subtitle")}</p>
      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {getPublishedUseCases().map((useCase) => (
          <Link key={useCase.slug} href={`${prefix}/use-cases/${useCase.slug}`}>
            <Card className="h-full transition-colors hover:border-primary">
              <CardHeader>
                <CardTitle className="text-lg">{useCase.content[locale].title}</CardTitle>
                <CardDescription>{useCase.content[locale].description}</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
