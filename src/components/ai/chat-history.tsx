"use client";

import { formatDistanceToNow } from "date-fns";
import { MessageSquare, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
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
  currentChatId: string | null;
  onSelectChat: (chatId: string | null) => void;
}

export function ChatHistory({ currentChatId, onSelectChat }: ChatHistoryProps) {
  const t = useTranslations("ai");
  const router = useRouter();
  const [chats, setChats] = useState<Chat[]>([]);
  const [loadingDelete, setLoadingDelete] = useState<string | null>(null);

  const fetchChats = useCallback(async () => {
    try {
      const res = await fetch("/api/ai/chats");
      if (!res.ok) return;
      const data = await res.json();
      setChats(data.chats || []);
    } catch {
      // silently fail
    }
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: Refresh list after the selected chat changes.
  useEffect(() => {
    fetchChats();
  }, [fetchChats, currentChatId]);

  const handleDelete = async (e: React.MouseEvent, chatId: string) => {
    e.stopPropagation();
    setLoadingDelete(chatId);
    try {
      const res = await fetch(`/api/ai/chats/${chatId}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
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
        <Button variant="outline" size="sm" className="w-full gap-2" onClick={handleNew}>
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
              <button
                type="button"
                key={chat.id}
                onClick={() => {
                  onSelectChat(chat.id);
                  router.push(`?id=${chat.id}`);
                }}
                className={cn(
                  "group w-full text-left rounded-md px-3 py-2 text-sm transition-colors hover:bg-muted",
                  currentChatId === chat.id && "bg-muted"
                )}
              >
                <div className="flex items-start justify-between gap-1">
                  <span className="line-clamp-2 flex-1 leading-snug">{chat.title}</span>
                  <button
                    type="button"
                    onClick={(e) => handleDelete(e, chat.id)}
                    disabled={loadingDelete === chat.id}
                    className="opacity-0 group-hover:opacity-100 shrink-0 rounded p-0.5 hover:bg-destructive/10 hover:text-destructive transition-opacity"
                    aria-label={t("deleteChat")}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
                <span className="text-xs text-muted-foreground mt-0.5 block">
                  {formatDistanceToNow(new Date(chat.updatedAt), { addSuffix: true })}
                </span>
              </button>
            ))}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
