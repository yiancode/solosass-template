"use client";

import {
  ArrowUpRight,
  Ban,
  Coins,
  Loader2,
  MoreHorizontal,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link, useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth/client";

type Action = "user" | "admin" | "credits" | "access";

export function AdminUserActions({
  userId,
  name,
  role,
  banned,
}: {
  userId: string;
  name: string;
  role: string;
  banned: boolean;
}) {
  const t = useTranslations("admin");
  const common = useTranslations("common");
  const router = useRouter();
  const trigger = useRef<HTMLButtonElement>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [amount, setAmount] = useState("");
  const [failure, setFailure] = useState("");
  const [loading, setLoading] = useState(false);
  const labels = {
    user: t("setAsUser"),
    admin: t("setAsAdmin"),
    credits: t("grantCredits"),
    access: banned ? t("unbanUser") : t("banUser"),
  };
  const valid = /^[1-9]\d*$/.test(amount) && Number(amount) <= 2147483647;
  function open(next: Action) {
    setAmount("");
    setFailure("");
    setAction(next);
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (loading || !action || (action === "credits" && !valid)) return;
    setLoading(true);
    setFailure("");
    try {
      if (action === "credits") {
        const res = await fetch("/api/admin/credits", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId, amount: Number(amount) }),
        });
        if (!res.ok || (await res.json()).success !== true) throw new Error();
        toast.success(t("granted", { amount }));
      } else if (action === "access") {
        const result = banned
          ? await authClient.admin.unbanUser({ userId })
          : await authClient.admin.banUser({ userId, banReason: "Admin action" });
        if (result.error) throw result.error;
        toast.success(t(banned ? "userUnbanned" : "userBanned"));
      } else {
        const result = await authClient.admin.setRole({ userId, role: action });
        if (result.error) throw result.error;
        toast.success(t("roleChanged", { role: t(action === "admin" ? "adminRole" : "user") }));
      }
      setAction(null);
      router.refresh();
    } catch {
      setFailure(
        t(
          action === "credits"
            ? "failedGrantCredits"
            : action === "access"
              ? "actionFailed"
              : "failedChangeRole"
        )
      );
    } finally {
      setLoading(false);
    }
  }
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            ref={trigger}
            variant="ghost"
            size="icon"
            className="max-lg:size-11"
            aria-label={t("userActions", { name })}
          >
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          onCloseAutoFocus={(e) => {
            if (action) e.preventDefault();
          }}
        >
          <DropdownMenuItem asChild>
            <Link href={`/admin/users/${userId}`} prefetch={false}>
              <ArrowUpRight />
              {t("detail")}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => open("credits")}>
            <Coins />
            {labels.credits}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={role === "user"} onSelect={() => open("user")}>
            <UserRound />
            {labels.user}
          </DropdownMenuItem>
          <DropdownMenuItem disabled={role === "admin"} onSelect={() => open("admin")}>
            <ShieldCheck />
            {labels.admin}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className={banned ? "text-emerald-700 dark:text-emerald-300" : "text-destructive"}
            onSelect={() => open("access")}
          >
            <Ban />
            {labels.access}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog
        open={!!action}
        onOpenChange={(v) => {
          if (!v && !loading) setAction(null);
        }}
      >
        <DialogContent
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            trigger.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>{action && labels[action]}</DialogTitle>
            <DialogDescription className="[overflow-wrap:anywhere]">
              {action === "credits"
                ? `${t("grantTo")} · ${name}`
                : `${t("confirmUser", { name })} ${t(action === "access" ? "banCaption" : "roleCaption")}`}
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-5" onSubmit={submit}>
            {action === "credits" && (
              <div className="space-y-2">
                <Label htmlFor="grant-amount">{t("creditInput")}</Label>
                <Input
                  id="grant-amount"
                  required
                  disabled={loading}
                  inputMode="numeric"
                  aria-invalid={!!amount && !valid}
                  aria-describedby="grant-guidance"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
                <p id="grant-guidance" className="text-sm text-muted-foreground">
                  {t("grantHint")}
                </p>
              </div>
            )}
            {failure && (
              <p role="alert" className="text-sm text-destructive">
                {failure}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={loading}
                onClick={() => setAction(null)}
              >
                {common("cancel")}
              </Button>
              <Button
                type="submit"
                variant={action === "access" && !banned ? "destructive" : "default"}
                disabled={loading || (action === "credits" && !valid)}
              >
                {loading && <Loader2 className="animate-spin" />}
                {common("confirm")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
