"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link, useRouter } from "@/i18n/navigation";
import { signIn } from "@/lib/auth/client";
import { CredentialForm, PasswordInput } from "./credential-form";

export function SignInForm({ canResetPassword = false }: { canResetPassword?: boolean }) {
  const t = useTranslations("auth");
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(undefined);
    setLoading(true);

    try {
      const result = await signIn.email({
        email,
        password,
        callbackURL: "/dashboard",
      });

      if (result.error) {
        setError(t(result.error.status === 401 ? "signInFailed" : "authFailed"));
      } else {
        router.push("/dashboard");
      }
    } catch {
      setError(t("authFailed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <CredentialForm onSubmit={handleSubmit} busy={loading} error={error}>
      <div className="space-y-2">
        <Label htmlFor="email">{t("email")}</Label>
        <Input
          id="email"
          type="email"
          placeholder={t("emailPlaceholder")}
          value={email}
          onChange={(e) => {
            setError(undefined);
            setEmail(e.target.value);
          }}
          required
          autoComplete="email"
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="password">{t("password")}</Label>
          {canResetPassword && (
            <Link
              href="/forgot-password"
              className="text-xs text-muted-foreground underline-offset-4 hover:underline"
            >
              {t("forgotPassword")}
            </Link>
          )}
        </div>
        <PasswordInput
          id="password"
          value={password}
          onChange={(e) => {
            setError(undefined);
            setPassword(e.target.value);
          }}
          required
          autoComplete="current-password"
        />
      </div>

      <Button
        type="submit"
        className="h-11 w-full bg-brand-action text-white hover:bg-brand-action/90"
        disabled={loading}
      >
        {loading && (
          <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
        )}
        {t("signIn")}
      </Button>
    </CredentialForm>
  );
}
