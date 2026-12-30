"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { cn } from "@/lib/utils";

type Sample = { day: string; requests: number; credits: number };

export function UsageChart({ data, title }: { data: Sample[]; title: string }) {
  const [metric, setMetric] = useState<"credits" | "requests">("requests");
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const t = useTranslations("dashboard");
  const format = useFormatter();
  const total = data.reduce((sum, d) => sum + d[metric], 0);
  const peak = Math.max(1, ...data.map((d) => d[metric]));
  const active = data.find((d) => d.day === selectedDay);
  const hasUsage = data.some((d) => d.requests || d.credits);
  const describe = (value: number) =>
    t(metric === "credits" ? "creditTotal" : "requestTotal", { count: format.number(value) });
  return (
    <section className="surface @container flex min-w-0 flex-col p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">{title}</h2>
        <div className="flex gap-0.5 rounded-lg bg-muted p-1">
          {(["requests", "credits"] as const).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={metric === key}
              onClick={() => {
                setMetric(key);
                setSelectedDay(null);
              }}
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
        <span className="font-semibold tabular-nums">{describe(total)}</span>
        <span className="text-xs text-muted-foreground">{t("week")}</span>
        <output className="ml-auto text-xs font-medium tabular-nums text-brand">
          {active && `${active.day} · ${describe(active[metric])}`}
        </output>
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
        {!hasUsage && (
          <p className="absolute inset-0 bottom-6 grid place-items-center text-xs text-muted-foreground">
            <span className="rounded bg-card px-3 py-2">{t("chartEmpty")}</span>
          </p>
        )}
        <div className="absolute inset-0 flex">
          {data.map((d) => {
            const value = d[metric];
            const full = format.number(value);
            const brief = format.number(value, {
              notation: "compact",
              maximumSignificantDigits: 3,
            });
            const selected = active?.day === d.day;
            return (
              <button
                type="button"
                className={cn(
                  "relative flex min-w-0 flex-1 flex-col items-center justify-end rounded-md text-[11px] tabular-nums",
                  hasUsage && "cursor-pointer hover:bg-brand/5 focus-visible:bg-brand/5",
                  selected && "bg-brand/5"
                )}
                key={d.day}
                aria-label={`${d.day} · ${describe(value)}`}
                aria-pressed={selected}
                disabled={!hasUsage}
                onClick={() => setSelectedDay(selected ? null : d.day)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setSelectedDay(null);
                }}
              >
                {value > 0 && (
                  <span
                    className="pb-1 font-medium text-[10px] @[300px]:text-[11px]"
                    title={String(value)}
                  >
                    <span className="@md:hidden">{full.length > 5 ? brief : full}</span>
                    <span className="hidden @md:inline">{full.length > 8 ? brief : full}</span>
                  </span>
                )}
                <span
                  className="w-[48%] max-w-10 rounded-t bg-brand motion-safe:transition-[height,opacity] duration-200"
                  style={{
                    height: `${(70 * value) / peak}%`,
                    opacity: active && !selected ? 0.42 : 1,
                  }}
                />
                <span
                  className={cn(
                    "h-7 pt-3 max-[365px]:text-[10px]",
                    selected ? "text-brand" : "text-muted-foreground"
                  )}
                >
                  {d.day}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
