"use client";

import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Loader2,
  RefreshCw,
  SkipForward,
  Webhook,
} from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

interface WebhookLogEntry {
  id: string;
  provider: string;
  eventType: string;
  eventId: string;
  status: "success" | "failed" | "skipped";
  payload: string | null;
  error: string | null;
  createdAt: string;
}

const STATUS_CONFIG = {
  success: { icon: CheckCircle2, cls: "text-emerald-700 dark:text-emerald-300" },
  failed: { icon: AlertCircle, cls: "text-destructive" },
  skipped: { icon: SkipForward, cls: "text-muted-foreground" },
};

function StatusBadge({ status }: { status: WebhookLogEntry["status"] }) {
  const t = useTranslations("webhookLogs");
  const config = STATUS_CONFIG[status];
  const Icon = config.icon;
  return (
    <span className={cn("flex items-center gap-1 text-xs font-medium", config.cls)}>
      <Icon className="h-3.5 w-3.5" />
      {t(status)}
    </span>
  );
}

export function WebhookLogViewer() {
  const t = useTranslations("webhookLogs");
  const fmt = useFormatter();
  const common = useTranslations("common");
  const request = useRef(0);
  const [failed, setFailed] = useState(false);
  const [logs, setLogs] = useState<WebhookLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [providerFilter, setProviderFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);

  const filtering = providerFilter !== "all" || statusFilter !== "all";
  const [hasMore, setHasMore] = useState(false);
  function clearFilters() {
    setProviderFilter("all");
    setStatusFilter("all");
  }
  const load = useCallback(
    async (p = 1) => {
      const seq = ++request.current;
      setFailed(false);
      setLoading(true);
      try {
        const params = new URLSearchParams({ page: String(p) });
        if (providerFilter !== "all") params.set("provider", providerFilter);
        if (statusFilter !== "all") params.set("status", statusFilter);
        const res = await fetch(`/api/admin/webhooks?${params}`, { cache: "no-store" });
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (!Array.isArray(data.logs)) throw new Error();
        if (seq !== request.current) return;
        setExpanded(null);
        setLogs(data.logs);
        setHasMore(data.hasMore === true);
        setPage(p);
      } catch {
        if (seq === request.current) setFailed(true);
      } finally {
        if (seq === request.current) setLoading(false);
      }
    },
    [providerFilter, statusFilter]
  );

  useEffect(() => {
    setPage(1);
    void load(1);
    return () => {
      request.current++;
    };
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="page-heading">
          <h1>{t("title")}</h1>
          <p>{t("subtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
          <Select value={providerFilter} onValueChange={setProviderFilter}>
            <SelectTrigger
              aria-label={t("allProviders")}
              className="w-auto min-w-0 max-sm:flex-1 data-[size=default]:h-10 max-sm:px-2 max-[360px]:gap-1 max-[360px]:pr-1 max-[360px]:text-[13px]"
            >
              <SelectValue placeholder={t("allProviders")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("allProviders")}</SelectItem>
              <SelectItem value="stripe">{t("stripe")}</SelectItem>
              <SelectItem value="creem">{t("creem")}</SelectItem>
              <SelectItem value="polar">{t("polar")}</SelectItem>
              <SelectItem value="dodo">{t("dodo")}</SelectItem>
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger
              aria-label={t("allStatus")}
              className="w-auto min-w-0 max-sm:flex-1 data-[size=default]:h-10 max-sm:px-2 max-[360px]:gap-1 max-[360px]:pr-1 max-[360px]:text-[13px]"
            >
              <SelectValue placeholder={t("allStatus")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("allStatus")}</SelectItem>
              <SelectItem value="success">{t("success")}</SelectItem>
              <SelectItem value="failed">{t("failed")}</SelectItem>
              <SelectItem value="skipped">{t("skipped")}</SelectItem>
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="icon"
            className="size-10"
            aria-label={t("refresh")}
            disabled={loading}
            onClick={() => load(page)}
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {filtering && (
        <div className="flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-1 text-sm text-muted-foreground">
          <span>{t("filterNote")}</span>
          <Button variant="ghost" className="text-brand" onClick={clearFilters}>
            {t("reset")}
          </Button>
        </div>
      )}
      {loading ? (
        <div className="empty-panel">
          <output className="sr-only">{common("loading")}</output>
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : failed ? (
        <div role="alert" className="empty-panel">
          {common("loadFailed")}
          <Button onClick={() => load(page)}>{common("retry")}</Button>
        </div>
      ) : logs.length === 0 ? (
        <div className="empty-panel">
          <Webhook aria-hidden="true" />
          <p>{t(filtering ? "noMatch" : "empty")}</p>
        </div>
      ) : (
        <div className="surface divide-y overflow-hidden">
          {logs.map((log) => (
            <div key={log.id} className={expanded === log.id ? "bg-brand/[.035]" : undefined}>
              <button
                type="button"
                aria-expanded={expanded === log.id}
                aria-controls={expanded === log.id ? `event-${log.id}` : undefined}
                onClick={() => setExpanded(expanded === log.id ? null : log.id)}
                className="flex w-full items-start gap-2 px-4 py-4 text-left hover:bg-muted/50 transition-colors focus-visible:-outline-offset-2 sm:gap-4 sm:px-5"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="outline" className="capitalize text-xs">
                      {log.provider}
                    </Badge>
                    <span className="font-mono text-sm font-medium [overflow-wrap:anywhere]">
                      {log.eventType}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5">
                    <StatusBadge status={log.status} />
                    <span className="text-xs text-muted-foreground">
                      {fmt.dateTime(new Date(log.createdAt), {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </span>
                    <span
                      className={cn(
                        "font-mono text-xs text-muted-foreground",
                        expanded === log.id ? "break-all" : "truncate"
                      )}
                    >
                      {log.eventId}
                    </span>
                  </div>
                  {log.error && (
                    <p
                      className={cn(
                        "text-xs text-destructive mt-2",
                        expanded === log.id ? "[overflow-wrap:anywhere]" : "truncate"
                      )}
                    >
                      {log.error}
                    </p>
                  )}
                </div>
                <ChevronDown
                  className={cn(
                    "size-4 shrink-0 self-center text-muted-foreground transition-transform",
                    expanded === log.id && "rotate-180"
                  )}
                />
              </button>
              {expanded === log.id && (
                <div id={`event-${log.id}`} className="px-4 pb-4 sm:px-5">
                  <pre className="text-xs leading-relaxed whitespace-pre-wrap break-all bg-card rounded-xl border p-4 overflow-auto max-h-60">
                    {(() => {
                      if (!log.payload) return t("emptyPayload");
                      try {
                        return JSON.stringify(JSON.parse(log.payload), null, 2);
                      } catch {
                        return log.payload;
                      }
                    })()}
                  </pre>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {!failed && !loading && (page > 1 || hasMore) && (
        <div className="flex justify-end items-center gap-2">
          <span className="text-xs text-muted-foreground mr-auto">{t("page", { page })}</span>
          <Button
            variant="outline"
            size="sm"
            disabled={loading || page <= 1}
            onClick={() => load(page - 1)}
          >
            {t("prev")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={loading || !hasMore}
            onClick={() => load(page + 1)}
          >
            {t("next")}
          </Button>
        </div>
      )}
    </div>
  );
}
