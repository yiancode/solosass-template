"use client";

import { Check, Copy, Terminal } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { siteConfig } from "@/config/site.config";

export function CloneCommand() {
  const t = useTranslations("landing");
  const [copied, setCopied] = useState(false);
  const command = `git clone ${siteConfig.landing.hero.ctaSecondary.href}`;
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 2200);
    return () => clearTimeout(id);
  }, [copied]);
  return (
    <div className="clone-command">
      <Terminal className="size-4 shrink-0 text-blue-300" aria-hidden="true" />
      <code className="min-w-0 flex-1 select-all overflow-x-auto whitespace-nowrap py-3" dir="ltr">
        {command}
      </code>
      <button
        type="button"
        aria-label={t(copied ? "copied" : "copy")}
        title={t("copy")}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(command);
            setCopied(true);
            toast.success(t("copied"));
          } catch {
            toast.error(t("copyFail"));
          }
        }}
      >
        {copied ? <Check className="size-4 text-emerald-300" /> : <Copy className="size-4" />}
      </button>
    </div>
  );
}
