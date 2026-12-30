"use client";

import {
  Bell,
  CheckCheck,
  CircleAlert,
  Clock,
  Coins,
  CreditCard,
  Loader2,
  Megaphone,
} from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

interface Notification {
  id: string;
  type: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

function NotificationIcon({ type }: { type: string }) {
  const Icon =
    (
      {
        payment_success: CreditCard,
        credit_added: Coins,
        credit_expiring: Clock,
        system: Megaphone,
      } as Record<string, typeof Bell>
    )[type] ?? Bell;
  return <Icon className="size-4 text-brand" />;
}

export function NotificationBell() {
  const t = useTranslations("notifications");
  const fmt = useFormatter();
  const [expanded, setExpanded] = useState<string | null>(null);
  const common = useTranslations("common");
  const [notifications, setNotifications] = useState<Notification[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [marking, setMarking] = useState<string | null>(null);
  const version = useRef(0);
  const unreadCount = notifications?.filter((item) => !item.isRead).length ?? 0;

  const fetchNotifications = useCallback(async () => {
    const request = ++version.current;
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (!Array.isArray(data.notifications)) throw new Error();
      if (request !== version.current) return;
      setNotifications(data.notifications);
      setFailed(false);
    } catch {
      if (request === version.current) setFailed(true);
    }
  }, []);

  useEffect(() => {
    if (marking) return;
    void fetchNotifications();
    const timer = setInterval(() => {
      if (!document.hidden) void fetchNotifications();
    }, 30_000);
    return () => {
      version.current++;
      clearInterval(timer);
    };
  }, [fetchNotifications, marking]);

  async function markRead(id?: string) {
    if (marking) return;
    setMarking(id ?? "all");
    version.current++;
    try {
      const url = id ? `/api/notifications/${encodeURIComponent(id)}` : "/api/notifications";
      const res = await fetch(url, { method: "PATCH" });
      if (!res.ok || (await res.json()).success !== true) throw new Error();
      setNotifications(
        (items) =>
          items?.map((item) => (!id || item.id === id ? { ...item, isRead: true } : item)) ?? null
      );
    } catch {
      toast.error(t("markFailed"));
    } finally {
      setMarking(null);
    }
  }

  return (
    <Popover
      onOpenChange={(open) => {
        if (!open) setExpanded(null);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={unreadCount ? t("unread", { count: unreadCount }) : t("title")}
          className="relative size-10"
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label={t("title")}
        collisionPadding={8}
        className="w-96 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl p-0"
      >
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h3 className="font-semibold text-sm">{t("title")}</h3>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-9 text-xs gap-1"
              onClick={() => void markRead()}
              disabled={!!marking}
            >
              {marking === "all" ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <CheckCheck className="h-3 w-3" />
              )}
              {t("markAllRead")}
            </Button>
          )}
        </div>
        <ScrollArea
          className={cn(
            "max-h-[calc(var(--radix-popover-content-available-height)-4rem)]",
            notifications?.length ? "h-80" : "h-40"
          )}
        >
          {failed && (
            <div
              role="alert"
              className="flex flex-col items-center gap-2 px-4 py-6 text-center text-sm"
            >
              <CircleAlert className="size-5 text-muted-foreground" aria-hidden="true" />
              {t("loadFailed")}
              <Button
                variant="outline"
                size="sm"
                disabled={!!marking}
                onClick={() => {
                  setFailed(false);
                  void fetchNotifications();
                }}
              >
                {common("retry")}
              </Button>
            </div>
          )}
          {!notifications ? (
            !failed && (
              <output className="block py-12 text-center text-sm text-muted-foreground">
                {common("loading")}
              </output>
            )
          ) : !notifications.length ? (
            !failed && (
              <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
                <Bell className="h-8 w-8 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">{t("empty")}</p>
              </div>
            )
          ) : (
            <div className="divide-y">
              {notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  aria-expanded={expanded === n.id}
                  onClick={() => {
                    setExpanded(expanded === n.id ? null : n.id);
                    if (!n.isRead && !marking) void markRead(n.id);
                  }}
                  className={cn(
                    "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:-outline-offset-2",
                    !n.isRead && "bg-brand/5"
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="grid size-8 shrink-0 place-items-center rounded-xl bg-brand/10"
                  >
                    <NotificationIcon type={n.type} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p
                        className={cn(
                          "text-sm font-medium [overflow-wrap:anywhere]",
                          expanded !== n.id && "truncate"
                        )}
                      >
                        {n.title}
                      </p>
                      {!n.isRead && <span className="h-2 w-2 shrink-0 rounded-full bg-blue-500" />}
                    </div>
                    <p
                      className={cn(
                        "mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-muted-foreground [overflow-wrap:anywhere]",
                        expanded !== n.id && "line-clamp-2"
                      )}
                    >
                      {n.body}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {fmt.dateTime(new Date(n.createdAt), {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
