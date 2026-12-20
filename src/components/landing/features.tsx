import {
  ArrowRight,
  ArrowUpRight,
  Boxes,
  BrainCircuit,
  Coins,
  CreditCard,
  Fingerprint,
  Users,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import { siteConfig } from "@/config/site.config";
import { Link } from "@/i18n/navigation";

const icons = {
  auth: Fingerprint,
  payments: CreditCard,
  models: BrainCircuit,
  credits: Coins,
  mcp: Boxes,
  teams: Users,
};

export async function Features() {
  const t = await getTranslations("landing");

  return (
    <section id="features" className="site-width kit" aria-labelledby="features-heading">
      <div className="kit-header">
        <h2 id="features-heading">{t("featuresTitle")}</h2>
        <Link href="/docs" className="kit-link">
          {t("docs")} <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <div className="kit-features">
        {siteConfig.landing.features.map(({ key, href }) => {
          const Icon = icons[key];
          return (
            <Link key={key} href={href}>
              <Icon size={28} strokeWidth={1.65} aria-hidden="true" />
              <h3>
                {t(`features.${key}.title`)}
                <ArrowUpRight size={17} aria-hidden="true" />
              </h3>
              <p>{t(`features.${key}.description`)}</p>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
