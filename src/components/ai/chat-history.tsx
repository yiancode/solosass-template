"use client";

import { formatDistanceToNow } from "date-fns";
import { MessageSquare, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
  const router = useRouter();
  const [chats, setChats] = useState<Chat[]>([]);
  const [loadingDelete, setLoadingDelete] = useState<string | null>(null);

  const version = useRef(0);
  const fetchChats = useCallback(async () => {
    const request = ++version.current;
    try {
      const res = await fetch("/api/ai/chats");
      if (!res.ok) return;
      const data = await res.json();
      if (request === version.current) setChats(data.chats || []);
    } catch {
      // silently fail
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

  const handleNew = () => {
    onSelectChat(null);
    router.push("?");
  };

  return (
    <div className="flex flex-col h-full border-r w-60 shrink-0">
      {/* New Chat button */}
      <div className="p-2 border-b">
        <Button
          variant="outline"
          size="sm"
          className="w-full gap-2"
          disabled={busy || loadingDelete !== null}
          onClick={handleNew}
        >
          <Plus className="h-4 w-4" />
          {t("newChat")}
        </Button>
      </div>

      {/* History list */}
      <ScrollArea className="flex-1">
        {chats.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
            <MessageSquare className="h-8 w-8 text-muted-foreground mb-2" />
            <p className="text-xs text-muted-foreground">{t("chatHistory")}</p>
          </div>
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
                  onClick={() => {
                    onSelectChat(chat.id);
                    router.push(`?id=${encodeURIComponent(chat.id)}`);
                  }}
                >
                  <span className="line-clamp-2 leading-snug">{chat.title}</span>
                  <span className="text-xs text-muted-foreground mt-0.5 block">
                    {formatDistanceToNow(new Date(chat.updatedAt), { addSuffix: true })}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={(e) => handleDelete(e, chat.id)}
                  disabled={busy || loadingDelete !== null}
                  className="shrink-0 rounded p-1 hover:bg-destructive/10 hover:text-destructive md:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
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
}
