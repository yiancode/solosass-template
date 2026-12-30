import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getDocsByLocale } from "@/lib/docs";

interface DocsPageProps {
  params: Promise<{ locale: string }>;
}

export default async function DocsPage({ params }: DocsPageProps) {
  const { locale } = await params;
  const allDocs = getDocsByLocale(locale);
  const prefix = locale === "en" ? "" : `/${locale}`;

  if (allDocs.length > 0) {
    redirect(`${prefix}/docs/${allDocs[0].slugAsParams}`);
  }

  const t = await getTranslations("docs");
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <p className="text-muted-foreground">{t("empty")}</p>
    </div>
  );
}
