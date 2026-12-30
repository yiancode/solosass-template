"use client";

import { Copy, Key, Loader2, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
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
      aria-label={t("copyKey")}
      className="h-7 w-7 shrink-0"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      <Copy className={`h-3.5 w-3.5 ${copied ? "text-green-500" : ""}`} />
    </Button>
  );
}

export function ApiKeysManager() {
  const t = useTranslations("apiKeys");
  const common = useTranslations("common");
  const requestVersion = useRef(0);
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
      toast.error(t("createFailed"));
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
    } catch {
      toast.error(t("revokeFailed"));
    } finally {
      setDeleteId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button className="h-10">
              <Plus />
              {t("create")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("createTitle")}</DialogTitle>
              <DialogDescription>{t("createDesc")}</DialogDescription>
            </DialogHeader>
            <div className="space-y-2 py-2">
              <Label htmlFor="key-name">{t("keyName")}</Label>
              <Input
                id="key-name"
                maxLength={64}
                disabled={creating}
                placeholder={t("keyNamePlaceholder")}
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && handleCreate()}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialogOpen(false)}>
                {t("cancel")}
              </Button>
              <Button onClick={handleCreate} disabled={creating || !newKeyName.trim()}>
                {creating ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                {t("generate")}
              </Button>
            </DialogFooter>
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
        <DialogContent className="grid-cols-1">
          <DialogHeader>
            <DialogTitle>{t("copyKey")}</DialogTitle>
            <DialogDescription>{t("copyKeyDesc")}</DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 font-mono text-sm">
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
        <div className="flex justify-center py-8">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : failed ? (
        <div role="alert" className="space-y-2 text-center">
          <p>{common("error")}</p>
          <Button onClick={() => void loadKeys()}>{common("retry")}</Button>
        </div>
      ) : keys.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed py-10 text-center">
          <Key className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        </div>
      ) : (
        <div className="divide-y rounded-lg border">
          {keys.map((key) => (
            <div key={key.id} className="flex items-center justify-between px-4 py-3">
              <div className="min-w-0">
                <p className="font-medium text-sm truncate">{key.name}</p>
                <p className="font-mono text-xs text-muted-foreground">{key.keyPrefix}••••••••</p>
                <p className="text-xs text-muted-foreground">
                  {t("created")} {new Date(key.createdAt).toLocaleDateString()}
                  {key.lastUsedAt
                    ? ` · ${t("lastUsed")} ${new Date(key.lastUsedAt).toLocaleDateString()}`
                    : ` · ${t("neverUsed")}`}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="text-destructive hover:text-destructive"
                disabled={deleteId !== null}
                onClick={() => handleRevoke(key.id)}
              >
                {deleteId === key.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
