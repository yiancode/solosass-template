"use client";

import { MoreHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { authClient } from "@/lib/auth/client";

interface AdminUserActionsProps {
  userId: string;
  name: string;
  role: string;
  banned: boolean;
}

export function AdminUserActions({ userId, name, role, banned }: AdminUserActionsProps) {
  const t = useTranslations("admin");
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handleBan = async () => {
    setLoading(true);
    try {
      if (banned) {
        await authClient.admin.unbanUser({ userId });
        toast.success(t("userUnbanned"));
      } else {
        await authClient.admin.banUser({ userId, banReason: "Admin action" });
        toast.success(t("userBanned"));
      }
      router.refresh();
    } catch {
      toast.error(t("actionFailed"));
    } finally {
      setLoading(false);
    }
  };

  const handleRoleChange = async (newRole: "user" | "admin") => {
    setLoading(true);
    try {
      await authClient.admin.setRole({ userId, role: newRole });
      toast.success(t("roleChanged", { role: newRole }));
      router.refresh();
    } catch {
      toast.error(t("failedChangeRole"));
    } finally {
      setLoading(false);
    }
  };

  const handleGrantCredits = async () => {
    const amount = prompt(t("enterCredits"));
    if (!amount || Number.isNaN(parseInt(amount, 10))) return;

    setLoading(true);
    try {
      const res = await fetch("/api/admin/credits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, amount: parseInt(amount, 10) }),
      });

      if (!res.ok) throw new Error("Failed");
      toast.success(t("granted", { amount }));
      router.refresh();
    } catch {
      toast.error(t("failedGrantCredits"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("userActions", { name })}
          disabled={loading}
        >
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem disabled={role === "user"} onClick={() => handleRoleChange("user")}>
          {t("setAsUser")}
        </DropdownMenuItem>
        <DropdownMenuItem disabled={role === "admin"} onClick={() => handleRoleChange("admin")}>
          {t("setAsAdmin")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={handleGrantCredits}>{t("grantCredits")}</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={handleBan}
          className={banned ? "text-green-600" : "text-destructive"}
        >
          {banned ? t("unbanUser") : t("banUser")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
