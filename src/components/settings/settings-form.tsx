"use client";

import { Camera, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
    setSavingName(true);
    try {
      const result = await authClient.updateUser({ name });
      if (result.error) {
        toast.error(result.error.message || t("updateFailed"));
      } else {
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

    if (file.size > 2 * 1024 * 1024) {
      toast.error(t("avatarFileTooLarge"));
      return;
    }

    setUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/user/avatar", { method: "POST", body: formData });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Upload failed");
      }
      const { url } = await res.json();
      setAvatarUrl(url);
      toast.success(t("avatarUpdated"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("avatarUploadFailed"));
    } finally {
      setUploadingAvatar(false);
      // Reset input so same file can be re-uploaded
      if (avatarInputRef.current) avatarInputRef.current.value = "";
    }
  };

  // ── Change Password ──
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();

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
    if (deleteEmail !== user.email) return;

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
    <div className="space-y-6">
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
                <AvatarImage src={avatarUrl || undefined} />
                <AvatarFallback className="text-lg">{name?.charAt(0).toUpperCase()}</AvatarFallback>
              </Avatar>
              <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity">
                {uploadingAvatar ? (
                  <Loader2 className="h-5 w-5 text-white animate-spin" />
                ) : (
                  <Camera className="h-5 w-5 text-white" />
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
              <p className="font-medium">{name}</p>
              <p className="text-sm text-muted-foreground">{user.email}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{t("avatarDesc")}</p>
            </div>
          </div>

          <Separator />

          {/* Display Name */}
          <form onSubmit={handleUpdateName} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">{t("displayName")}</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={100}
              />
            </div>
            <Button type="submit" disabled={savingName || name === user.name}>
              {savingName ? t("saving") : t("saveChanges")}
            </Button>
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
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="currentPassword">{t("currentPassword")}</Label>
              <Input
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
              <Input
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
              <Input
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
        <CardContent>
          <Button variant="outline" onClick={handleSignOut}>
            {t("signOut")}
          </Button>
        </CardContent>
      </Card>

      {/* ── Danger Zone ── */}
      <Card className="border-destructive/50">
        <CardHeader>
          <CardTitle className="text-destructive">{t("dangerZone")}</CardTitle>
          <CardDescription>{t("dangerZoneDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4">
            <p className="font-medium text-sm">{t("deleteAccount")}</p>
            <p className="text-sm text-muted-foreground mt-1">{t("deleteAccountDesc")}</p>
          </div>
          <form onSubmit={handleDeleteAccount} className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="deleteEmail">{t("deleteAccountConfirm")}</Label>
              <Input
                id="deleteEmail"
                type="email"
                value={deleteEmail}
                onChange={(e) => setDeleteEmail(e.target.value)}
                placeholder={user.email}
                required
              />
            </div>
            <Button
              type="submit"
              variant="destructive"
              disabled={deleting || deleteEmail !== user.email}
            >
              {deleting ? t("deleting") : t("deleteAccountButton")}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
