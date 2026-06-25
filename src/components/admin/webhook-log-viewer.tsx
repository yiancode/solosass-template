"use client";

import { AlertCircle, CheckCircle2, Loader2, RefreshCw, SkipForward } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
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
  payload: string;
  error: string | null;
  createdAt: string;
}

const STATUS_CONFIG = {
  success: { label: "Success", icon: CheckCircle2, cls: "text-green-600" },
  failed: { label: "Failed", icon: AlertCircle, cls: "text-red-600" },
  skipped: { label: "Skipped", icon: SkipForward, cls: "text-muted-foreground" },
};

function StatusBadge({ status }: { status: WebhookLogEntry["status"] }) {
  const config = STATUS_CONFIG[status];
  const Icon = config.icon;
  return (
    <span className={cn("flex items-center gap-1 text-xs font-medium", config.cls)}>
      <Icon className="h-3.5 w-3.5" />
      {config.label}
    </span>
  );
}

export function WebhookLogViewer() {
  const t = useTranslations("webhookLogs");
  const [logs, setLogs] = useState<WebhookLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [providerFilter, setProviderFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);

  const load = useCallback(
    async (p = 1) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ page: String(p) });
        if (providerFilter !== "all") params.set("provider", providerFilter);
        if (statusFilter !== "all") params.set("status", statusFilter);
        const res = await fetch(`/api/admin/webhooks?${params}`);
        const data = await res.json();
        setLogs(data.logs ?? []);
        setPage(p);
      } finally {
        setLoading(false);
      }
    },
    [providerFilter, statusFilter]
  );

  useEffect(() => {
    load(1);
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">{t("title")}</h2>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        <div className="flex gap-2">
          <Select value={providerFilter} onValueChange={setProviderFilter}>
            <SelectTrigger className="w-32 h-8">
              <SelectValue placeholder="Provider" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Providers</SelectItem>
              <SelectItem value="stripe">Stripe</SelectItem>
              <SelectItem value="creem">Creem</SelectItem>
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-32 h-8">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="success">Success</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
              <SelectItem value="skipped">Skipped</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => load(page)}>
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : logs.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-12 text-center">
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        </div>
      ) : (
        <div className="rounded-lg border divide-y">
          {logs.map((log) => (
            <div key={log.id}>
              <button
                type="button"
                onClick={() => setExpanded(expanded === log.id ? null : log.id)}
                className="flex w-full items-start gap-4 px-4 py-3 text-left hover:bg-muted/50 transition-colors"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="outline" className="capitalize text-xs">
                      {log.provider}
                    </Badge>
                    <span className="font-mono text-sm truncate">{log.eventType}</span>
                  </div>
                  <div className="flex items-center gap-3 mt-1">
                    <StatusBadge status={log.status} />
                    <span className="text-xs text-muted-foreground">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                    <span className="font-mono text-xs text-muted-foreground truncate">
                      {log.eventId}
                    </span>
                  </div>
                  {log.error && <p className="text-xs text-red-600 mt-1 truncate">{log.error}</p>}
                </div>
              </button>
              {expanded === log.id && (
                <div className="px-4 pb-4">
                  <pre className="text-xs bg-muted rounded-md p-3 overflow-x-auto max-h-60">
                    {(() => {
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
      {logs.length >= 50 && (
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => load(page - 1)}>
            Previous
          </Button>
          <Button variant="outline" size="sm" onClick={() => load(page + 1)}>
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
