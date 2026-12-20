import { ArrowRight, Github } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { siteConfig } from "@/config/site.config";
import { Link } from "@/i18n/navigation";

export async function CTA() {
  const t = await getTranslations("landing");

  return (
    <section className="site-width start">
      <div>
        <h2>{t("ctaTitle", { name: siteConfig.name })}</h2>
        <p>{t("ctaSubtitle", { count: siteConfig.auth.newUserCredits })}</p>
      </div>
      <div className="summit-actions">
        <Link className="summit-button" href={siteConfig.landing.hero.ctaPrimary.href}>
          {t("heroCta")} <ArrowRight size={18} aria-hidden="true" />
        </Link>
        <a
          href={siteConfig.social.github}
          className="summit-button summit-outline"
          target="_blank"
          rel="noopener noreferrer"
        >
          <Github size={18} aria-hidden="true" />
          {t("ctaSecondary")}
        </a>
      </div>
    </section>
  );
}
