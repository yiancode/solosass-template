import { getTranslations } from "next-intl/server";
import { siteConfig } from "@/config/site.config";
import { Link } from "@/i18n/navigation";
import { Brand } from "./brand";

export async function Footer() {
  const landing = await getTranslations("landing");
  const t = await getTranslations("footer");

  return (
    <footer className="border-t bg-muted/50">
      <div className="site-width py-12">
        <div className="grid grid-cols-2 gap-8 md:grid-cols-[2fr_1fr_1fr_1fr]">
          {/* Brand */}
          <div className="col-span-2 md:col-span-1">
            <Brand />
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground max-w-64">
              {landing("footerDescription")}
            </p>
          </div>

          {/* Product */}
          <div>
            <h3 className="font-semibold text-sm mb-3">{t("product")}</h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>
                <Link href="/#features" className="hover:text-foreground transition-colors">
                  {t("features")}
                </Link>
              </li>
              <li>
                <Link href="/pricing" className="hover:text-foreground transition-colors">
                  {t("pricing")}
                </Link>
              </li>
              <li>
                <Link href="/use-cases" className="hover:text-foreground transition-colors">
                  {t("useCases")}
                </Link>
              </li>
              <li>
                <Link href="/docs" className="hover:text-foreground transition-colors">
                  {t("docs")}
                </Link>
              </li>
              <li>
                <Link href="/blog" className="hover:text-foreground transition-colors">
                  {t("blog")}
                </Link>
              </li>
            </ul>
          </div>

          {/* Company */}
          <div>
            <h3 className="font-semibold text-sm mb-3">{t("company")}</h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>
                <Link
                  href={siteConfig.social.github}
                  className="hover:text-foreground transition-colors"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("github")}
                </Link>
              </li>
              <li>
                <Link
                  href={siteConfig.social.twitter}
                  className="hover:text-foreground transition-colors"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("twitter")}
                </Link>
              </li>
              {siteConfig.social.discord && (
                <li>
                  <Link
                    href={siteConfig.social.discord}
                    className="hover:text-foreground transition-colors"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("discord")}
                  </Link>
                </li>
              )}
              {siteConfig.social.email && (
                <li>
                  <a
                    href={`mailto:${siteConfig.social.email}`}
                    className="hover:text-foreground transition-colors"
                  >
                    {t("contact")}
                  </a>
                </li>
              )}
            </ul>
          </div>

          {/* Legal */}
          <div>
            <h3 className="font-semibold text-sm mb-3">{t("legal")}</h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>
                <a
                  href={`${siteConfig.social.github}/blob/main/LICENSE`}
                  className="hover:text-foreground transition-colors"
                >
                  {t("license")}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 border-t pt-6 text-xs text-muted-foreground">
          <p>
            &copy; {new Date().getFullYear()} {siteConfig.name}. {t("allRightsReserved")}
          </p>
        </div>
      </div>
    </footer>
  );
}
