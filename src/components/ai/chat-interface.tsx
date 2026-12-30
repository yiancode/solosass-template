"use client";

import { useChat } from "ai/react";
import { ArrowUp, Bot, User } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { siteConfig } from "@/config/site.config";
import { estimateMessageCredits } from "@/lib/ai/metering";
import { isModelEnabled } from "@/lib/ai/models";
import { cn } from "@/lib/utils";
import { ChatHistory } from "./chat-history";
import { ModelSelector } from "./model-selector";

interface ChatInterfaceProps {
  initialBalance: number;
  initialChatId?: string | null;
}

export function ChatInterface({ initialBalance, initialChatId = null }: ChatInterfaceProps) {
  const t = useTranslations("ai");
  const [selectedModel, setSelectedModel] = useState<string>(siteConfig.ai.defaultModel);
  const [balance, setBalance] = useState(initialBalance);
  const [chatId, setChatId] = useState<string | null>(initialChatId);
  const [loadingHistory, setLoadingHistory] = useState(Boolean(initialChatId));
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const common = useTranslations("common");
  const newStream = useRef<string | null>(null);
  const search = useSearchParams();
  const requested = search.get("id") || null;
  const lastRequested = useRef(requested);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  const refreshBalance = useCallback(async () => {
    try {
      const res = await fetch("/api/credits/balance");
      if (res.ok) setBalance((await res.json()).data.balance);
    } catch {
      // Keep showing the last known balance
    }
  }, []);

  const { messages, input, handleInputChange, handleSubmit, isLoading, setMessages } = useChat({
    api: "/api/ai/chat",
    body: { modelId: selectedModel, chatId },
    initialMessages: [],
    onResponse: (response) => {
      const newChatId = response.headers.get("X-Chat-Id");
      if (newChatId && !chatId) {
        newStream.current = newChatId;
        setChatId(newChatId);
        window.history.replaceState(null, "", `?id=${encodeURIComponent(newChatId)}`);
      }
    },
    onFinish: () => {
      setTimeout(scrollToBottom, 100);
      // The final price depends on the tokens used, which only the server knows.
      void refreshBalance();
    },
    onError: (error) => {
      void refreshBalance();
      const message = error.message;
      if (message.includes("Insufficient credits")) {
        toast.error(t("insufficientCredits"));
      } else {
        toast.error(t("somethingWentWrong"));
      }
    },
  });

  // Back/forward may arrive during generation. Keep this stream bound to its own chat.
  useEffect(() => {
    if (isLoading || requested === lastRequested.current) return;
    lastRequested.current = requested;
    setChatId(requested);
  }, [isLoading, requested]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: Retry reissues the current request.
  useEffect(() => {
    // The server just assigned this id. Loading its first saved prompt would
    // replace the assistant response that is still streaming.
    if (chatId && newStream.current === chatId) return;
    newStream.current = null;
    setMessages([]);
    setLoadFailed(false);
    setLoadingHistory(Boolean(chatId));
    if (!chatId) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function loadHistory(id: string) {
      try {
        const res = await fetch(`/api/ai/chats/${encodeURIComponent(id)}`, {
          signal,
          cache: "no-store",
        });
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (signal.aborted) return;
        if (data.chat?.id !== id || !Array.isArray(data.messages)) throw new Error();
        setMessages(
          data.messages.map((m: { id: string; role: "assistant" | "user"; content: string }) => ({
            id: m.id,
            role: m.role,
            content: m.content,
          }))
        );
        if (isModelEnabled(data.chat.model)) setSelectedModel(data.chat.model);
        scrollToBottom();
      } catch {
        if (!signal.aborted) setLoadFailed(true);
      } finally {
        if (!signal.aborted) setLoadingHistory(false);
      }
    }
    void loadHistory(chatId);
    return () => controller.abort();
  }, [chatId, attempt, scrollToBottom, setMessages]);

  const handleSelectChat = (id: string | null) => {
    if (isLoading || chatId === id) return;
    setMessages([]);
    setLoadingHistory(Boolean(id));
    setChatId(id);
  };

  const busy = isLoading || loadingHistory || loadFailed;
  const handleNewSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    if (busy) {
      e.preventDefault();
      return;
    }
    handleSubmit(e);
    setTimeout(scrollToBottom, 100);
  };

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Sidebar: chat history */}
      <ChatHistory busy={isLoading} currentChatId={chatId} onSelectChat={handleSelectChat} />

      {/* Main chat area */}
      <div className="flex flex-col flex-1 min-w-0">
        {/* Header */}
        <div className="flex items-center justify-between border-b px-4 py-3 shrink-0">
          <h1 className="font-semibold">{t("title")}</h1>
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted-foreground">
              {t("creditsLabel", { count: balance })}
            </span>
            <ModelSelector selectedModel={selectedModel} onModelChange={setSelectedModel} />
          </div>
        </div>

        {/* Messages */}
        <ScrollArea className="flex-1 p-4">
          {loadingHistory ? (
            <output>{common("loading")}</output>
          ) : loadFailed ? (
            <div className="text-center space-y-3" role="alert">
              <p>{t("somethingWentWrong")}</p>
              <Button onClick={() => setAttempt((n) => n + 1)}>{common("retry")}</Button>
            </div>
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center py-20">
              <Bot className="h-12 w-12 text-muted-foreground mb-4" />
              <h2 className="text-xl font-semibold">{t("howCanIHelp")}</h2>
              <p className="text-muted-foreground mt-2">
                {t("usingModel", { model: selectedModel })} &middot;{" "}
                {t("estimatePerMessage", { count: estimateMessageCredits(selectedModel) })}
              </p>
            </div>
          ) : (
            <div className="space-y-4 max-w-2xl mx-auto">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={cn(
                    "flex gap-3",
                    message.role === "user" ? "justify-end" : "justify-start"
                  )}
                >
                  {message.role === "assistant" && (
                    <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center flex-shrink-0">
                      <Bot className="h-4 w-4 text-primary-foreground" />
                    </div>
                  )}

                  <div
                    className={cn(
                      "rounded-lg px-4 py-2 max-w-[80%] text-sm",
                      message.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"
                    )}
                  >
                    <p className="whitespace-pre-wrap">{message.content}</p>
                  </div>

                  {message.role === "user" && (
                    <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </div>
              ))}

              {isLoading && (
                <div className="flex gap-3">
                  <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center flex-shrink-0">
                    <Bot className="h-4 w-4 text-primary-foreground" />
                  </div>
                  <div className="rounded-lg px-4 py-2 bg-muted">
                    <span className="flex gap-1">
                      <span className="animate-bounce">·</span>
                      <span className="animate-bounce [animation-delay:150ms]">·</span>
                      <span className="animate-bounce [animation-delay:300ms]">·</span>
                    </span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </ScrollArea>

        {/* Input */}
        <div className="border-t p-4 shrink-0">
          <form onSubmit={handleNewSubmit} className="flex gap-2 max-w-2xl mx-auto">
            <Input
              value={input}
              onChange={handleInputChange}
              placeholder={t("placeholder")}
              disabled={busy}
              className="flex-1"
            />
            <Button type="submit" size="icon" disabled={busy || !input.trim()}>
              <ArrowUp className="h-4 w-4" />
            </Button>
          </form>
          <p className="text-center text-xs text-muted-foreground mt-2">
            {t("estimatePerMessage", { count: estimateMessageCredits(selectedModel) })}
          </p>
        </div>
      </div>
    </div>
  );
}
