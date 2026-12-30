"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { cn } from "@/lib/utils";

type Sample = { day: string; requests: number; credits: number };

export function UsageChart({ data, title }: { data: Sample[]; title: string }) {
  const [metric, setMetric] = useState<"credits" | "requests">("requests");
  const t = useTranslations("dashboard");
  const format = useFormatter();
  const total = data.reduce((sum, d) => sum + d[metric], 0);
  const peak = Math.max(1, ...data.map((d) => d[metric]));
  return (
    <section className="surface flex min-w-0 flex-col p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">{title}</h2>
        <div className="flex gap-0.5 rounded-lg bg-muted p-1">
          {(["requests", "credits"] as const).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={metric === key}
              onClick={() => setMetric(key)}
              className={cn(
                "rounded-md min-h-9 sm:min-h-0 px-2.5 py-1.5 text-xs font-medium transition-colors",
                metric === key
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {t(key === "credits" ? "creditsMode" : "requestsMode")}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <output className="font-semibold tabular-nums">
          {t(metric === "credits" ? "creditTotal" : "requestTotal", {
            count: format.number(total),
          })}
        </output>
        <span className="text-xs text-muted-foreground">{t("week")}</span>
      </div>
      <div className="relative mt-3 flex min-h-36 flex-1">
        <div
          className="pointer-events-none absolute inset-x-0 top-4 bottom-7 flex flex-col justify-between"
          aria-hidden="true"
        >
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="border-b border-dashed last:border-solid" />
          ))}
        </div>
        {data.every((day) => !day.requests) && (
          <p className="absolute inset-0 bottom-6 grid place-items-center text-xs text-muted-foreground">
            <span className="rounded bg-card px-3 py-2">{t("chartEmpty")}</span>
          </p>
        )}
        <div className="absolute inset-0 flex">
          {data.map((d) => (
            <div
              className="relative flex min-w-0 flex-1 flex-col items-center justify-end text-[11px] tabular-nums"
              key={d.day}
            >
              <span
                className={cn("max-w-full truncate pb-1 font-medium", !d[metric] && "sr-only")}
                title={String(d[metric])}
              >
                {format.number(d[metric])}
              </span>
              <div
                className="w-[48%] max-w-10 rounded-t bg-brand transition-[height] duration-200"
                style={{ height: `${(70 * d[metric]) / peak}%` }}
              />
              <span className="h-7 pt-3 max-[365px]:text-[10px] text-muted-foreground">
                {d.day}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
