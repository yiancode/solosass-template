import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { siteConfig } from "@/config/site.config";

export async function LogoCloud() {
  const t = await getTranslations("landing");

  return (
    <section className="tool-strip" aria-label={t("logoCloudTitle")}>
      <div className="site-width">
        <p>{t("logoCloudTitle")}</p>
        <ul>
          {siteConfig.landing.logoCloud.map(({ name, logo }) => (
            <li key={name}>
              <Image src={logo} alt="" width={30} height={30} />
              <span>{name}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
