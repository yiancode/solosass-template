import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site.config";

export async function CTA() {
  const t = await getTranslations("landing");

  return (
    <section className="py-20 bg-primary text-primary-foreground">
      <div className="container mx-auto max-w-4xl px-4 text-center">
        <h2 className="text-3xl font-bold tracking-tight md:text-4xl">{t("ctaTitle")}</h2>
        <p className="mt-4 text-lg opacity-90 max-w-xl mx-auto">
          {t("ctaSubtitle", { name: siteConfig.name })}
        </p>
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
          <Button size="lg" variant="secondary" asChild>
            <Link href="/sign-up">{t("ctaPrimary")}</Link>
          </Button>
          <Button
            size="lg"
            variant="outline"
            className="border-primary-foreground/20 hover:bg-primary-foreground/10"
            asChild
          >
            <Link href={siteConfig.social.github} target="_blank" rel="noopener noreferrer">
              {t("ctaSecondary")}
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
