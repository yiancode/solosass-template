"use client";

import { CheckCircle2, Loader2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { TurnstileWidget } from "@/components/security/turnstile-widget";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface WaitlistFormProps {
  /** Where the form is placed, stored with the entry (e.g. "landing") */
  source?: string;
  /** Extra context stored with the entry */
  metadata?: Record<string, string>;
  className?: string;
}

const ERROR_CODES = ["rate_limited", "invalid", "challenge"] as const;

/** Email capture with Turnstile. Drop it into any page or section. */
export function WaitlistForm({ source, metadata, className }: WaitlistFormProps) {
  const t = useTranslations("waitlist");
  const locale = useLocale();
  const [email, setEmail] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<"idle" | "loading" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setStatus("loading");
    setError(null);
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, source, metadata, locale, turnstileToken: token }),
      });
      if (res.ok) {
        setStatus("done");
        return;
      }
      const { code } = await res.json();
      setError(t(`errors.${ERROR_CODES.find((item) => item === code) ?? "unknown"}`));
    } catch {
      setError(t("errors.unknown"));
    }
    setStatus("idle");
    // Turnstile tokens are single use.
    setToken(null);
    setAttempt((value) => value + 1);
  }

  if (status === "done") {
    return (
      <output className={cn("flex items-center gap-2 text-sm font-medium", className)}>
        <CheckCircle2 className="h-4 w-4 text-green-600" />
        {t("success")}
      </output>
    );
  }

  return (
    <form onSubmit={handleSubmit} className={cn("space-y-3", className)}>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          aria-label={t("emailLabel")}
          placeholder={t("emailPlaceholder")}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <Button type="submit" disabled={status === "loading"}>
          {status === "loading" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {t("submit")}
        </Button>
      </div>
      <TurnstileWidget key={attempt} onToken={setToken} />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
