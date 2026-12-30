"use client";

import { History, MessageSquare, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

interface Chat {
  id: string;
  title: string;
  model: string;
  updatedAt: string;
}

interface ChatHistoryProps {
  busy: boolean;
  currentChatId: string | null;
  onSelectChat: (chatId: string | null) => void;
}

export function ChatHistory({ busy, currentChatId, onSelectChat }: ChatHistoryProps) {
  const t = useTranslations("ai");
  const format = useFormatter();
  const common = useTranslations("common");
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [chats, setChats] = useState<Chat[]>([]);
  const [loadingDelete, setLoadingDelete] = useState<string | null>(null);

  const version = useRef(0);
  const fetchChats = useCallback(async () => {
    const request = ++version.current;
    try {
      const res = await fetch("/api/ai/chats");
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (!Array.isArray(data.chats)) throw new Error();
      if (request !== version.current) return;
      setChats(data.chats);
      setStatus("ready");
    } catch {
      if (request === version.current) setStatus("error");
    }
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: Refresh list after the selected chat changes.
  useEffect(() => {
    fetchChats();
  }, [fetchChats, currentChatId, busy]);

  const handleDelete = async (e: React.MouseEvent, chatId: string) => {
    e.stopPropagation();
    setLoadingDelete(chatId);
    try {
      const res = await fetch(`/api/ai/chats/${chatId}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      version.current++;
      setChats((prev) => prev.filter((c) => c.id !== chatId));
      if (currentChatId === chatId) {
        onSelectChat(null);
        router.push("?");
      }
    } catch {
      toast.error(t("somethingWentWrong"));
    } finally {
      setLoadingDelete(null);
    }
  };

  const selectChat = (id: string | null) => {
    setOpen(false);
    onSelectChat(id);
    router.push(id ? `?id=${encodeURIComponent(id)}` : "?");
  };

  const history = (
    <div className="flex flex-col h-full min-h-0">
      {/* New Chat button */}
      <div className="p-2 border-b">
        <Button
          variant="outline"
          size="sm"
          className="w-full gap-2"
          disabled={busy || loadingDelete !== null}
          onClick={() => selectChat(null)}
        >
          <Plus className="h-4 w-4" />
          {t("newChat")}
        </Button>
      </div>

      {/* History list */}
      <ScrollArea className="flex-1">
        {status === "error" && (
          <div role="alert" className="space-y-2 p-4 text-center text-sm">
            <p>{t("historyError")}</p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setStatus("loading");
                void fetchChats();
              }}
            >
              {common("retry")}
            </Button>
          </div>
        )}
        {chats.length === 0 ? (
          status === "loading" ? (
            <output className="block p-4 text-center text-sm">{common("loading")}</output>
          ) : (
            status === "ready" && (
              <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                <MessageSquare className="h-8 w-8 text-muted-foreground mb-2" />
                <p className="text-xs text-muted-foreground">{t("noChats")}</p>
              </div>
            )
          )
        ) : (
          <div className="p-2 space-y-1">
            {chats.map((chat) => (
              <div
                key={chat.id}
                className={cn(
                  "group flex items-start w-full rounded-md px-3 py-2 hover:bg-muted",
                  currentChatId === chat.id && "bg-muted"
                )}
              >
                <button
                  type="button"
                  className="text-left flex-1 min-w-0 text-sm"
                  disabled={busy || loadingDelete !== null}
                  onClick={() => selectChat(chat.id)}
                >
                  <span className="line-clamp-2 leading-snug [overflow-wrap:anywhere]">
                    {chat.title}
                  </span>
                  <span className="text-xs text-muted-foreground mt-0.5 block">
                    {format.relativeTime(new Date(chat.updatedAt), new Date())}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={(e) => handleDelete(e, chat.id)}
                  disabled={busy || loadingDelete !== null}
                  className="shrink-0 rounded p-2 hover:bg-destructive/10 hover:text-destructive lg:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                  aria-label={t("deleteChat")}
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </ScrollArea>
    </div>
  );

  return (
    <>
      <aside
        className="absolute inset-y-0 left-0 hidden w-60 border-r lg:block"
        aria-label={t("chatHistory")}
      >
        {history}
      </aside>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button variant="outline" size="icon" className="lg:hidden" aria-label={t("chatHistory")}>
            <History />
          </Button>
        </DialogTrigger>
        <DialogContent
          aria-describedby={undefined}
          className="h-[min(75dvh,32rem)] grid-cols-1 grid-rows-[auto_minmax(0,1fr)]"
        >
          <DialogTitle>{t("chatHistory")}</DialogTitle>
          {history}
        </DialogContent>
      </Dialog>
    </>
  );
}
