import { ArrowRight, ArrowUpRight, Github } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { siteConfig } from "@/config/site.config";
import { Link } from "@/i18n/navigation";
import { Demo } from "./demo";

export async function Hero() {
  const t = await getTranslations("landing");
  const { hero } = siteConfig.landing;

  return (
    <section className="summit" aria-labelledby="hero-heading">
      <div className="summit-art" aria-hidden="true" />
      <div className="site-width summit-body">
        <a
          href={hero.ctaSecondary.href}
          className="summit-repo"
          target="_blank"
          rel="noopener noreferrer"
        >
          <Github size={16} aria-hidden="true" />
          {t("heroBadge")}
          <ArrowUpRight size={14} aria-hidden="true" />
        </a>
        <h1 id="hero-heading">
          {t("heroTitle")}
          <br />
          {t.rich("heroLine", { accent: (text) => <em>{text}</em> })}
        </h1>
        <p>{t("heroSubtitle")}</p>
        <div className="summit-actions">
          <Link className="summit-button" href={hero.ctaPrimary.href}>
            {t("heroCta")}
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <Demo />
        </div>
      </div>
    </section>
  );
}
