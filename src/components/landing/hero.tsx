import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site.config";

export async function Hero() {
  const t = await getTranslations("landing");
  const { hero } = siteConfig.landing;

  return (
    <section className="relative overflow-hidden py-24 md:py-32">
      {/* Background decoration */}
      <div className="absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute left-[50%] top-0 h-[600px] w-[600px] -translate-x-1/2 rounded-full bg-gradient-to-br from-primary/10 to-transparent blur-3xl" />
      </div>

      <div className="container mx-auto max-w-4xl px-4 text-center">
        <Badge variant="secondary" className="mb-6">
          {t("heroBadge")}
        </Badge>

        <h1 className="text-4xl font-bold tracking-tight md:text-6xl lg:text-7xl">
          {t("heroTitle")
            .split("\n")
            .map((line, i, arr) => (
              <span key={line}>
                {line}
                {i < arr.length - 1 && <br />}
              </span>
            ))}
        </h1>

        <p className="mt-6 max-w-2xl mx-auto text-lg text-muted-foreground md:text-xl">
          {t("heroSubtitle")}
        </p>

        <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
          <Button size="lg" asChild>
            <Link href={hero.ctaPrimary.href}>{t("heroCta")}</Link>
          </Button>
          <Button size="lg" variant="outline" asChild>
            <Link href={hero.ctaSecondary.href} target="_blank" rel="noopener noreferrer">
              {t("heroCtaSecondary")}
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
