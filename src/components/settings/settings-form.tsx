"use client";

import { Camera, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { PasswordInput } from "@/components/auth/credential-form";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Separator } from "@/components/ui/separator";
import { authClient } from "@/lib/auth/client";
import { DELETE_ACCOUNT_ERRORS } from "@/lib/auth/delete-account-errors";

// Better Auth error code -> message key
const DELETE_ERROR_MESSAGES: Record<string, string> = {
  // The session is older than Better Auth's `freshAge`
  SESSION_EXPIRED: "deleteAccountReauth",
  [DELETE_ACCOUNT_ERRORS.lastWorkspaceOwner]: "deleteAccountLastOwner",
  [DELETE_ACCOUNT_ERRORS.subscriptionCancelFailed]: "deleteAccountSubscriptionFailed",
};

interface SettingsFormProps {
  user: {
    id: string;
    name: string;
    email: string;
    image?: string | null;
  };
}

export function SettingsForm({ user }: SettingsFormProps) {
  const t = useTranslations("settings");

  // Profile
  const router = useRouter();
  const common = useTranslations("common");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [savedName, setSavedName] = useState(user.name);
  const [name, setName] = useState(user.name);
  const [savingName, setSavingName] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(user.image ?? null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  // Password
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  // Delete account
  const [deleteEmail, setDeleteEmail] = useState("");
  const [deleting, setDeleting] = useState(false);

  // ── Update Name ──
  const handleUpdateName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || name === savedName || savingName) return;
    setSavingName(true);
    try {
      const result = await authClient.updateUser({ name });
      if (result.error) {
        toast.error(result.error.message || t("updateFailed"));
      } else {
        setSavedName(name);
        router.refresh();
        toast.success(t("nameUpdated"));
      }
    } catch {
      toast.error(t("updateFailed"));
    } finally {
      setSavingName(false);
    }
  };

  // ── Upload Avatar ──
  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type && !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) {
      e.target.value = "";
      toast.error(t("avatarType"));
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      e.target.value = "";
      toast.error(t("avatarFileTooLarge"));
      return;
    }

    setUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/user/avatar", { method: "POST", body: formData });
      if (!res.ok) throw new Error(t("avatarUploadFailed"));
      const { url } = await res.json();
      if (typeof url !== "string" || !url) throw new Error(t("avatarUploadFailed"));
      setAvatarUrl(url);
      router.refresh();
      toast.success(t("avatarUpdated"));
    } catch {
      toast.error(t("avatarUploadFailed"));
    } finally {
      setUploadingAvatar(false);
      // Reset input so same file can be re-uploaded
      if (avatarInputRef.current) avatarInputRef.current.value = "";
    }
  };

  // ── Change Password ──
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();

    if (savingPassword) return;
    if (newPassword.length < 8) {
      toast.error(t("passwordTooShort"));
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error(t("passwordsDoNotMatch"));
      return;
    }

    setSavingPassword(true);
    try {
      const result = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: true,
      });
      if (result.error) {
        toast.error(result.error.message || t("passwordChangeFailed"));
      } else {
        toast.success(t("passwordChanged"));
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      }
    } catch {
      toast.error(t("passwordChangeFailed"));
    } finally {
      setSavingPassword(false);
    }
  };

  // ── Delete Account ──
  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleting || deleteEmail !== user.email) return;

    setDeleting(true);
    try {
      const result = await authClient.deleteUser({
        callbackURL: "/",
      });
      if (result.error) {
        toast.error(t(DELETE_ERROR_MESSAGES[result.error.code ?? ""] ?? "deleteAccountFailed"));
      } else {
        toast.success(t("deleteAccountSuccess"));
        window.location.href = "/";
      }
    } catch {
      toast.error(t("deleteAccountFailed"));
    } finally {
      setDeleting(false);
    }
  };

  // ── Sign Out ──
  const handleSignOut = async () => {
    await authClient.signOut({
      fetchOptions: {
        onSuccess: () => {
          window.location.href = "/";
        },
      },
    });
  };

  return (
    <div className="settings-panels space-y-5">
      {/* ── Profile Card ── */}
      <Card>
        <CardHeader>
          <CardTitle>{t("profile")}</CardTitle>
          <CardDescription>{t("profileDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Avatar */}
          <div className="flex items-center gap-4">
            <button
              type="button"
              className="relative group shrink-0 rounded-full"
              onClick={() => avatarInputRef.current?.click()}
              disabled={uploadingAvatar}
              aria-label={t("avatar")}
            >
              <Avatar className="h-16 w-16">
                <AvatarImage alt="" src={avatarUrl || undefined} />
                <AvatarFallback className="bg-brand/10 text-xl font-semibold text-brand">
                  {savedName?.charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="absolute -right-1 bottom-0 flex size-7 items-center justify-center rounded-full border-2 border-card bg-brand-action transition-colors group-hover:bg-primary">
                {uploadingAvatar ? (
                  <Loader2 className="size-3.5 text-white animate-spin" />
                ) : (
                  <Camera className="size-3.5 text-white" />
                )}
              </div>
            </button>
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={handleAvatarChange}
              disabled={uploadingAvatar}
            />
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <p className="font-semibold">{savedName}</p>
              <p className="text-sm text-muted-foreground">{user.email}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{t("avatarDesc")}</p>
            </div>
          </div>

          <Separator />

          {/* Display Name */}
          <form
            onSubmit={handleUpdateName}
            className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]"
          >
            <div className="min-w-0 space-y-2">
              <Label htmlFor="name">{t("displayName")}</Label>
              <Input
                id="name"
                autoComplete="name"
                disabled={savingName}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={100}
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                disabled={savingName || name === savedName}
                variant="ghost"
                onClick={() => setName(savedName)}
              >
                {t("reset")}
              </Button>
              <Button type="submit" disabled={savingName || name === savedName || !name.trim()}>
                {savingName ? t("saving") : t("saveChanges")}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* ── Change Password Card ── */}
      <Card>
        <CardHeader>
          <CardTitle>{t("changePassword")}</CardTitle>
          <CardDescription>{t("changePasswordDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleChangePassword} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="currentPassword">{t("currentPassword")}</Label>
              <PasswordInput
                disabled={savingPassword}
                id="currentPassword"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="newPassword">{t("newPassword")}</Label>
              <PasswordInput
                disabled={savingPassword}
                id="newPassword"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
                autoComplete="new-password"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirmPassword">{t("confirmNewPassword")}</Label>
              <PasswordInput
                disabled={savingPassword}
                id="confirmPassword"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={8}
                autoComplete="new-password"
              />
            </div>
            <Button
              type="submit"
              className="justify-self-start sm:col-span-2"
              disabled={savingPassword || !currentPassword || !newPassword || !confirmPassword}
            >
              {savingPassword ? t("changingPassword") : t("changePassword")}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* ── Account Card ── */}
      <Card>
        <CardHeader>
          <CardTitle>{t("account")}</CardTitle>
          <CardDescription>{t("accountDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button variant="outline" onClick={handleSignOut}>
            {t("signOut")}
          </Button>
          <Dialog
            open={deleteOpen}
            onOpenChange={(open) => {
              if (!deleting) {
                setDeleteOpen(open);
                setDeleteEmail("");
              }
            }}
          >
            <DialogTrigger asChild>
              <Button
                variant="ghost"
                className="text-destructive hover:bg-destructive/5 hover:text-destructive"
              >
                {t("deleteAccount")}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("deleteAccount")}</DialogTitle>
                <DialogDescription>{t("deleteAccountDesc")}</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleDeleteAccount} className="space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="deleteEmail">{t("deleteAccountConfirm")}</Label>
                  <Input
                    id="deleteEmail"
                    type="email"
                    value={deleteEmail}
                    disabled={deleting}
                    onChange={(e) => setDeleteEmail(e.target.value)}
                    placeholder={user.email}
                    required
                    autoComplete="off"
                  />
                </div>
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={deleting}
                    onClick={() => {
                      setDeleteEmail("");
                      setDeleteOpen(false);
                    }}
                  >
                    {common("cancel")}
                  </Button>
                  <Button
                    type="submit"
                    variant="destructive"
                    disabled={deleting || deleteEmail !== user.email}
                  >
                    {t(deleting ? "deleting" : "deleteAccountButton")}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </CardContent>
      </Card>
    </div>
  );
}
