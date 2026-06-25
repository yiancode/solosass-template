import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { siteConfig } from "@/config/site.config";

export async function LogoCloud() {
  const t = await getTranslations("landing");
  const { logoCloud } = siteConfig.landing;

  return (
    <section className="py-12 border-y bg-muted/20">
      <div className="container mx-auto max-w-5xl px-4">
        <p className="text-center text-sm text-muted-foreground mb-8">{t("logoCloudTitle")}</p>
        <div className="flex flex-wrap items-center justify-center gap-8">
          {logoCloud.map((item) => (
            <div
              key={item.name}
              className="flex items-center gap-2 text-sm font-medium text-muted-foreground"
            >
              <Image
                src={item.logo}
                alt={item.name}
                width={24}
                height={24}
                className="h-6 w-6 dark:invert"
              />
              <span>{item.name}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
