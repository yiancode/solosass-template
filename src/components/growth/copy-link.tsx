"use client";

import { Check, Copy } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function CopyLink({ value, label }: { value: string; label: string }) {
  const t = useTranslations("common");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <div className="flex items-center gap-2 rounded-md bg-muted px-3 py-2">
      <code
        className="min-w-0 flex-1 select-all overflow-x-auto whitespace-nowrap py-2 text-sm"
        dir="ltr"
      >
        {value}
      </code>
      <Button
        variant="ghost"
        size="icon"
        className="size-10"
        aria-label={copied ? t("copied") : label}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            toast.success(t("copied"));
          } catch {
            toast.error(t("copyFailed"));
          }
        }}
      >
        {copied ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
      </Button>
    </div>
  );
}
