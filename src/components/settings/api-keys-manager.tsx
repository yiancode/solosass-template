"use client";

import { Check, Copy, Key, Loader2, Plus } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { RemoveDialog } from "@/components/shared/remove-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface ApiKey {
  id: string;
  keyPrefix: string;
  name: string;
  lastUsedAt: string | null;
  createdAt: string;
  expiresAt: string | null;
}

function CopyButton({ text }: { text: string }) {
  const t = useTranslations("apiKeys");
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={copied ? t("copied") : t("copyKey")}
      className="size-10 shrink-0"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          toast.error(t("copyFailed"));
          return;
        }
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? <Check className="size-4 text-emerald-600" /> : <Copy className="size-4" />}
    </Button>
  );
}

export function ApiKeysManager() {
  const t = useTranslations("apiKeys");
  const common = useTranslations("common");
  const requestVersion = useRef(0);
  const format = useFormatter();
  const [createError, setCreateError] = useState(false);
  const createTrigger = useRef<HTMLButtonElement>(null);
  const [failed, setFailed] = useState(false);
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newKeyName, setNewKeyName] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [revealDialogOpen, setRevealDialogOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const loadKeys = useCallback(async () => {
    const version = ++requestVersion.current;
    setLoading(true);
    setFailed(false);
    try {
      const res = await fetch("/api/api-keys", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (!Array.isArray(data.keys)) throw new Error();
      if (version === requestVersion.current) setKeys(data.keys);
    } catch {
      if (version === requestVersion.current) setFailed(true);
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadKeys();
  }, [loadKeys]);

  async function handleCreate() {
    if (creating || !newKeyName.trim()) return;
    setCreateError(false);
    setCreating(true);
    try {
      const res = await fetch("/api/api-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newKeyName.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.key) throw new Error();
      setRevealedKey(data.key);
      setRevealDialogOpen(true);
      setDialogOpen(false);
      setNewKeyName("");
      await loadKeys();
    } catch (_e) {
      setCreateError(true);
    } finally {
      setCreating(false);
    }
  }

  async function handleRevoke(id: string) {
    setDeleteId(id);
    try {
      const res = await fetch(`/api/api-keys/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok || (await res.json()).success !== true) throw new Error();
      requestVersion.current++;
      setKeys((k) => k.filter((key) => key.id !== id));
      toast.success(t("revoked"));
      await loadKeys();
      return true;
    } catch {
      return false;
    } finally {
      setDeleteId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="page-heading">
          <h1>{t("title")}</h1>
          <p>{t("subtitle")}</p>
        </div>
        <Dialog
          open={dialogOpen}
          onOpenChange={(v) => {
            if (!creating) {
              setCreateError(false);
              setNewKeyName("");
              setDialogOpen(v);
            }
          }}
        >
          <DialogTrigger asChild>
            <Button ref={createTrigger} className="console-action">
              <Plus />
              {t("create")}
            </Button>
          </DialogTrigger>
          <DialogContent
            aria-busy={creating}
            onCloseAutoFocus={(e) => {
              if (revealDialogOpen) e.preventDefault();
            }}
          >
            <DialogHeader>
              <DialogTitle>
                <Key />
                {t("createTitle")}
              </DialogTitle>
              <DialogDescription>{t("createDesc")}</DialogDescription>
            </DialogHeader>
            <form
              className="space-y-5"
              onSubmit={(e) => {
                e.preventDefault();
                void handleCreate();
              }}
            >
              <div className="space-y-2">
                <Label htmlFor="key-name">{t("keyName")}</Label>
                <Input
                  id="key-name"
                  maxLength={64}
                  disabled={creating}
                  placeholder={t("keyNamePlaceholder")}
                  value={newKeyName}
                  onChange={(e) => {
                    setNewKeyName(e.target.value);
                    setCreateError(false);
                  }}
                />
              </div>
              {createError && (
                <p role="alert" className="form-issue">
                  {t("createFailed")}
                </p>
              )}
              <DialogFooter>
                <Button
                  type="button"
                  disabled={creating}
                  variant="outline"
                  onClick={() => setDialogOpen(false)}
                >
                  {t("cancel")}
                </Button>
                <Button type="submit" disabled={creating || !newKeyName.trim()}>
                  {creating ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                  {t("generate")}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* One-time reveal dialog */}
      <Dialog
        open={revealDialogOpen}
        onOpenChange={(open) => {
          setRevealDialogOpen(open);
          if (!open) setRevealedKey(null);
        }}
      >
        <DialogContent
          className="grid-cols-1"
          onInteractOutside={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            createTrigger.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>
              <Key />
              {t("copyKey")}
            </DialogTitle>
            <DialogDescription>{t("copyKeyDesc")}</DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 rounded-xl border border-brand/25 bg-brand/5 p-3 font-mono text-sm">
            <span className="min-w-0 flex-1 select-all break-all">{revealedKey}</span>
            {revealedKey && <CopyButton text={revealedKey} />}
          </div>
          <DialogFooter>
            <Button
              onClick={() => {
                setRevealDialogOpen(false);
                setRevealedKey(null);
              }}
            >
              {t("done")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Key list */}
      {loading ? (
        <div className="empty-panel">
          <output className="sr-only">{common("loading")}</output>
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : failed ? (
        <div role="alert" className="empty-panel">
          <p>{common("loadFailed")}</p>
          <Button onClick={() => void loadKeys()}>{common("retry")}</Button>
        </div>
      ) : keys.length === 0 ? (
        <div className="empty-panel">
          <Key aria-hidden="true" />
          <p className="font-semibold text-foreground">{t("empty")}</p>
          <p className="max-w-sm">{t("emptyHint")}</p>
        </div>
      ) : (
        <div className="surface divide-y">
          {keys.map((key) => (
            <div key={key.id} className="flex min-w-0 items-center gap-3 p-4 sm:gap-4 sm:px-6">
              <Key
                aria-hidden="true"
                className="hidden size-10 shrink-0 rounded-xl bg-brand/10 p-2.5 text-brand sm:block"
              />
              <div className="grid min-w-0 flex-1 gap-2 text-xs text-muted-foreground sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div className="min-w-0 space-y-1.5">
                  <p className="text-sm font-semibold text-foreground [overflow-wrap:anywhere]">
                    {key.name}
                  </p>
                  <code className="block w-fit rounded-md bg-muted px-2 py-1">
                    {key.keyPrefix}••••••••
                  </code>
                </div>
                <div className="space-y-1 sm:text-right">
                  <p>
                    {t("created")}{" "}
                    {format.dateTime(new Date(key.createdAt), { dateStyle: "medium" })}
                  </p>
                  <p>
                    {key.lastUsedAt
                      ? t("lastUsed") +
                        " " +
                        format.dateTime(new Date(key.lastUsedAt), { dateStyle: "medium" })
                      : t("neverUsed")}
                  </p>
                  {key.expiresAt && (
                    <p>
                      {t("expires", {
                        date: format.dateTime(new Date(key.expiresAt), { dateStyle: "medium" }),
                      })}
                    </p>
                  )}
                </div>
              </div>
              <RemoveDialog
                disabled={deleteId !== null}
                confirmLabel={t("revoke")}
                title={t("confirmRevoke", { name: key.name })}
                description={t("revokeDesc")}
                onConfirm={() => handleRevoke(key.id)}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
