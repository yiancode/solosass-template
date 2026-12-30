"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link, useRouter as useLocaleRouter } from "@/i18n/navigation";
import { signUp } from "@/lib/auth/client";
import { getPostSignUpDestination } from "@/lib/auth/post-sign-up";
import { CredentialForm, PasswordInput } from "./credential-form";

export function SignUpForm({
  emailVerificationEnabled = false,
}: {
  emailVerificationEnabled?: boolean;
}) {
  const t = useTranslations("auth");
  const router = useLocaleRouter();
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [created, setCreated] = useState(false);
  const destination = getPostSignUpDestination(emailVerificationEnabled);
  const nav = useTranslations("nav");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(false);
    setLoading(true);

    try {
      const result = await signUp.email({
        name,
        email,
        password,
        callbackURL: "/dashboard",
      });

      if (result.error) {
        setError(true);
      } else {
        setCreated(true);
        if (!destination) return;
        router.push(destination);
        router.refresh();
      }
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  if (created) {
    return (
      <output className="block rounded-md border p-4 text-center text-sm">
        {destination ? t("accountCreated") : t("checkEmailVerify")}
        {destination && (
          <Link className="ml-2 text-brand underline underline-offset-4" href={destination}>
            {nav("dashboard")}
          </Link>
        )}
      </output>
    );
  }

  return (
    <CredentialForm
      onSubmit={handleSubmit}
      busy={loading}
      error={error ? t("signUpFailed") : undefined}
    >
      <div className="space-y-2">
        <Label htmlFor="name">{t("name")}</Label>
        <Input
          id="name"
          type="text"
          placeholder={t("namePlaceholder")}
          value={name}
          onChange={(e) => {
            setError(false);
            setName(e.target.value);
          }}
          required
          autoComplete="name"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="email">{t("email")}</Label>
        <Input
          id="email"
          type="email"
          placeholder={t("emailPlaceholder")}
          value={email}
          onChange={(e) => {
            setError(false);
            setEmail(e.target.value);
          }}
          required
          autoComplete="email"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="password">{t("password")}</Label>
        <PasswordInput
          id="password"
          placeholder={t("passwordPlaceholder")}
          minLength={8}
          value={password}
          onChange={(e) => {
            setError(false);
            setPassword(e.target.value);
          }}
          required
          autoComplete="new-password"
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
        {t("signUp")}
      </Button>
    </CredentialForm>
  );
}
