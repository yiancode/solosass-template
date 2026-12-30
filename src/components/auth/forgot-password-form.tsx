"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth/client";
import { CredentialForm } from "./credential-form";

export function ForgotPasswordForm() {
  const t = useTranslations("forgotPassword");
  const tAuth = useTranslations("auth");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { error } = await authClient.requestPasswordReset({
        email,
        redirectTo: "/reset-password",
      });
      if (error) throw new Error("Failed");
      setSent(true);
    } catch {
      toast.error(t("failed"));
    } finally {
      setLoading(false);
    }
  };

  if (sent) {
    return (
      <div className="rounded-lg border p-6 text-center space-y-2">
        <p className="font-medium">{t("checkEmail")}</p>
        <p className="text-sm text-muted-foreground">{t("checkEmailDesc", { email })}</p>
      </div>
    );
  }

  return (
    <CredentialForm onSubmit={handleSubmit} busy={loading}>
      <div className="space-y-2">
        <Label htmlFor="email">{tAuth("email")}</Label>
        <Input
          id="email"
          type="email"
          placeholder={tAuth("emailPlaceholder")}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
        />
      </div>
      <Button type="submit" className="h-11 w-full" disabled={loading}>
        {loading && (
          <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
        )}
        {loading ? t("sending") : t("sendLink")}
      </Button>
    </CredentialForm>
  );
}
