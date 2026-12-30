"use client";

import { useChat } from "ai/react";
import { ArrowUp, ArrowUpRight, CodeXml, FilePenLine, ListChecks, User } from "lucide-react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

import { ScrollArea } from "@/components/ui/scroll-area";
import { siteConfig } from "@/config/site.config";
import { estimateMessageCredits } from "@/lib/ai/metering";
import { getEnabledModels, isModelEnabled } from "@/lib/ai/models";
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

  const composer = useRef<HTMLTextAreaElement>(null);
  const submitted = useRef("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }, []);

  const refreshBalance = useCallback(async () => {
    try {
      const res = await fetch("/api/credits/balance");
      if (res.ok) setBalance((await res.json()).data.balance);
    } catch {
      // Keep showing the last known balance
    }
  }, []);

  const { messages, input, setInput, handleInputChange, handleSubmit, isLoading, setMessages } =
    useChat({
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
        submitted.current = "";
        setTimeout(scrollToBottom, 100);
        // The final price depends on the tokens used, which only the server knows.
        void refreshBalance();
      },
      onError: (error) => {
        const draft = submitted.current;
        if (draft) setInput((current) => current || draft);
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

  const modelName =
    getEnabledModels().find((model) => model.id === selectedModel)?.name ?? selectedModel;
  const busy = isLoading || loadingHistory || loadFailed;
  const handleNewSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    if (busy || !input.trim()) {
      e.preventDefault();
      return;
    }
    submitted.current = input;
    handleSubmit(e);
    setTimeout(scrollToBottom, 100);
  };

  return (
    <div className="relative flex h-[calc(100dvh-3.5rem)] flex-col overflow-hidden md:h-[calc(100dvh-4rem)] lg:pl-60 bg-card">
      <header className="flex flex-wrap items-center gap-3 border-b px-4 sm:px-6 py-3 shrink-0">
        <ChatHistory busy={isLoading} currentChatId={chatId} onSelectChat={handleSelectChat} />
        <h1 className="font-semibold">{t("title")}</h1>
        <span className="ml-auto rounded-lg bg-brand/5 px-2.5 py-1 text-xs font-medium tabular-nums text-brand">
          {t("creditsLabel", { count: balance })}
        </span>
        <ModelSelector
          disabled={isLoading || loadingHistory}
          selectedModel={selectedModel}
          onModelChange={setSelectedModel}
        />
      </header>

      {/* Messages */}
      <ScrollArea className="min-h-0 flex-1 p-4">
        {loadingHistory ? (
          <output>{common("loading")}</output>
        ) : loadFailed ? (
          <div className="text-center space-y-3" role="alert">
            <p>{t("somethingWentWrong")}</p>
            <Button onClick={() => setAttempt((n) => n + 1)}>{common("retry")}</Button>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-6 min-h-[53dvh] sm:min-h-[60dvh]">
            <Image
              src="/brand/peak.svg"
              alt=""
              width={64}
              height={64}
              className="mb-5 dark:brightness-150"
            />
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              {t("howCanIHelp")}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {t("usingModel", { model: modelName })}
            </p>
            <div className="mt-7 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-center">
              {[ListChecks, CodeXml, FilePenLine].map((Icon, i) => (
                <button
                  key={t(`prompt${i + 1}`)}
                  type="button"
                  disabled={!!input.trim()}
                  onClick={() => {
                    setInput(t(`draft${i + 1}`));
                    composer.current?.focus();
                  }}
                  className="flex min-h-11 items-center gap-2 rounded-xl border bg-background px-3.5 text-sm font-medium transition-colors enabled:hover:border-brand/40 enabled:hover:bg-accent disabled:opacity-50"
                >
                  <Icon className="size-4 text-brand" />
                  {t(`prompt${i + 1}`)}
                  <ArrowUpRight className="ml-auto size-3.5 text-muted-foreground" />
                </button>
              ))}
            </div>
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
                  <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
                    <Image src="/brand/peak.svg" alt="" width={22} height={22} />
                  </div>
                )}

                <div
                  className={cn(
                    "min-w-0 rounded-2xl px-4 py-3 max-w-[80%] text-sm leading-6",
                    message.role === "user" ? "bg-brand-action text-white" : "bg-muted/60"
                  )}
                >
                  <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{message.content}</p>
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
                <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
                  <Image src="/brand/peak.svg" alt="" width={22} height={22} />
                </div>
                <div className="rounded-lg px-4 py-2 bg-muted">
                  <output className="flex gap-1" aria-label={t("thinking")}>
                    <span className="animate-bounce">·</span>
                    <span className="animate-bounce [animation-delay:150ms]">·</span>
                    <span className="animate-bounce [animation-delay:300ms]">·</span>
                  </output>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}
      </ScrollArea>

      {/* Input */}
      <div className="px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] shrink-0">
        <form
          onSubmit={handleNewSubmit}
          className="mx-auto flex max-w-2xl items-end gap-2 rounded-2xl border border-input bg-card p-2 shadow-sm focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20"
        >
          <textarea
            rows={1}
            ref={composer}
            onKeyDown={(event) => {
              if (
                event.key !== "Enter" ||
                event.shiftKey ||
                event.nativeEvent.isComposing ||
                event.keyCode === 229
              )
                return;
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }}
            value={input}
            onChange={handleInputChange}
            aria-label={t("placeholder")}
            placeholder={t("placeholder")}
            disabled={busy}
            className="min-h-11 max-h-[min(28dvh,12rem)] min-w-0 flex-1 resize-none bg-transparent px-2 py-2.5 text-base leading-6 outline-none [field-sizing:content] placeholder:text-muted-foreground md:text-sm md:leading-6"
          />
          <Button
            type="submit"
            aria-label={t("send")}
            className="size-11 rounded-xl bg-brand-action text-white hover:bg-brand-action/90 disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"
            size="icon"
            disabled={busy || !input.trim()}
          >
            <ArrowUp className="h-4 w-4" />
          </Button>
        </form>
        <p className="text-center text-xs text-muted-foreground mt-2">
          {t("estimatePerMessage", { count: estimateMessageCredits(selectedModel) })}
          <span className="hidden sm:inline"> · {t("newline")}</span>
        </p>
      </div>
    </div>
  );
}
