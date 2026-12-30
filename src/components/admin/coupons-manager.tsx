"use client";

import { Loader2, Plus, Ticket } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { RemoveDialog } from "@/components/shared/remove-dialog";
import { Badge } from "@/components/ui/badge";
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

interface Coupon {
  id: string;
  code: string;
  credits: number;
  maxUses: number | null;
  usedCount: number;
  expiresAt: string | null;
  createdAt: string;
}

export function AdminCouponsManager() {
  const t = useTranslations("coupons");
  const common = useTranslations("common");
  const [failed, setFailed] = useState(false);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ code: "", credits: "", maxUses: "", expiresAt: "" });
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const res = await fetch("/api/admin/coupons", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (!Array.isArray(data.coupons)) throw new Error();
      setCoupons(data.coupons);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const positive = (v: string) => /^[1-9]\d*$/.test(v) && Number(v) <= 2147483647;
  const valid =
    form.code.trim() !== "" && positive(form.credits) && (!form.maxUses || positive(form.maxUses));
  const [createError, setCreateError] = useState("");
  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (creating || !valid) return;
    setCreateError("");
    setCreating(true);
    try {
      const res = await fetch("/api/admin/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: form.code.toUpperCase(),
          credits: Number(form.credits),
          maxUses: form.maxUses ? Number(form.maxUses) : null,
          expiresAt: form.expiresAt || null,
        }),
      });
      const data = await res.json();
      if (res.status === 409) {
        setCreateError(t("exists"));
        return;
      }
      if (!res.ok || !data.coupon) throw new Error();
      setDialogOpen(false);
      setForm({ code: "", credits: "", maxUses: "", expiresAt: "" });
      toast.success(t("created"));
      await load();
    } catch {
      setCreateError(t("createFailed"));
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(id: string) {
    setDeleteId(id);
    try {
      const res = await fetch(`/api/admin/coupons/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setCoupons((c) => c.filter((coupon) => coupon.id !== id));
      toast.success(t("deleted"));
    } catch {
      toast.error(t("deleteFailed"));
    } finally {
      setDeleteId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <div className="page-heading">
          <h1>{t("title")}</h1>
          <p>{t("subtitle")}</p>
        </div>
        <Dialog
          open={dialogOpen}
          onOpenChange={(open) => {
            if (!creating) {
              setCreateError("");
              setDialogOpen(open);
            }
          }}
        >
          <DialogTrigger asChild>
            <Button>
              <Plus className="size-4" /> {t("create")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("createTitle")}</DialogTitle>
              <DialogDescription>{t("createDesc")}</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreate} onChange={() => setCreateError("")} className="space-y-5">
              <fieldset disabled={creating} className="space-y-4 py-2 [&_label]:mb-2">
                <div>
                  <Label htmlFor="coupon-code">{t("code")}</Label>
                  <Input
                    id="coupon-code"
                    required
                    placeholder={t("example")}
                    value={form.code}
                    onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                  />
                </div>
                <div>
                  <Label htmlFor="coupon-credits">{t("credits")}</Label>
                  <Input
                    id="coupon-credits"
                    type="number"
                    min="1"
                    step="1"
                    placeholder="100"
                    value={form.credits}
                    onChange={(e) => setForm((f) => ({ ...f, credits: e.target.value }))}
                  />
                </div>
                <div>
                  <Label htmlFor="coupon-maxUses">
                    {t("maxUses")} ({t("optional")})
                  </Label>
                  <Input
                    id="coupon-maxUses"
                    type="number"
                    min="1"
                    step="1"
                    placeholder="10"
                    value={form.maxUses}
                    onChange={(e) => setForm((f) => ({ ...f, maxUses: e.target.value }))}
                  />
                </div>
                <div>
                  <Label htmlFor="coupon-expiresAt">
                    {t("expiresAt")} ({t("optional")})
                  </Label>
                  <Input
                    id="coupon-expiresAt"
                    type="date"
                    value={form.expiresAt}
                    onChange={(e) => setForm((f) => ({ ...f, expiresAt: e.target.value }))}
                  />
                </div>
              </fieldset>
              {createError && (
                <p role="alert" className="text-sm text-destructive">
                  {createError}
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
                <Button type="submit" disabled={creating || !valid}>
                  {creating && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  {t("create")}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {loading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : failed ? (
        <div className="empty-panel" role="alert">
          {common("loadFailed")}
          <Button onClick={() => void load()}>{common("retry")}</Button>
        </div>
      ) : coupons.length === 0 ? (
        <div className="empty-panel">
          <Ticket aria-hidden="true" />
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        </div>
      ) : (
        <div className="surface divide-y">
          {coupons.map((c) => (
            <div key={c.id} className="flex items-center justify-between px-4 py-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 [overflow-wrap:anywhere]">
                  <span className="font-mono font-bold text-sm">{c.code}</span>
                  <Badge variant="secondary">
                    {c.credits} {t("credits")}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {t("used")}: {c.usedCount}
                  {c.maxUses != null ? ` / ${c.maxUses}` : " / ∞"}
                  {c.expiresAt
                    ? ` · ${t("expires")} ${new Date(c.expiresAt).toLocaleDateString()}`
                    : ""}
                </p>
              </div>
              <RemoveDialog
                disabled={deleteId !== null}
                title={t("confirmDelete", { code: c.code })}
                description={t("deleteHint")}
                onConfirm={() => handleDelete(c.id)}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
