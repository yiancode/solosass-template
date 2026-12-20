"use client";

import { Play } from "lucide-react";
import { useTranslations } from "next-intl";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { siteConfig } from "@/config/site.config";

export function Demo() {
  const t = useTranslations("landing");

  return (
    <Dialog>
      <DialogTrigger className="summit-button summit-outline">
        <Play size={16} fill="currentColor" aria-hidden="true" />
        {t("demo")}
      </DialogTrigger>
      <DialogContent className="gap-3 p-4 sm:max-w-4xl" aria-describedby={undefined}>
        <DialogTitle className="pr-8 text-base">
          {t("demoTitle", { name: siteConfig.name })}
        </DialogTitle>
        {/* The screen recording has no audio track. The dialog mounts only on demand. */}
        <video
          className="aspect-video max-h-[72svh] w-full rounded-md bg-black"
          src={siteConfig.landing.hero.demo}
          aria-label={t("demo")}
          muted
          playsInline
          autoPlay
          controls
        />
      </DialogContent>
    </Dialog>
  );
}
