"use client";

import { Languages } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { usePathname, useRouter } from "@/i18n/navigation";

export function LanguageToggle({ onSwitch }: { onSwitch?: () => void }) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const router = useRouter();
  const locale = useLocale() === "zh" ? "en" : "zh";
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={t("language")}
      title={t("language")}
      onClick={() => {
        onSwitch?.();
        router.replace(pathname + window.location.search + window.location.hash, { locale });
      }}
    >
      <Languages aria-hidden="true" />
    </Button>
  );
}
