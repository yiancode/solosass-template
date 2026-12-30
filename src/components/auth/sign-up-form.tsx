"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter as useLocaleRouter } from "@/i18n/navigation";
import { signUp } from "@/lib/auth/client";
import { getPostSignUpDestination } from "@/lib/auth/post-sign-up";
import { CredentialForm } from "./credential-form";

export function SignUpForm({
  emailVerificationEnabled = false,
}: {
  emailVerificationEnabled?: boolean;
}) {
  const t = useTranslations("auth");
  const router = useLocaleRouter();
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [checkEmail, setCheckEmail] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const result = await signUp.email({
        name,
        email,
        password,
        callbackURL: "/dashboard",
      });

      if (result.error) {
        toast.error(t("signUpFailed"));
      } else {
        const destination = getPostSignUpDestination(emailVerificationEnabled);
        if (!destination) {
          setCheckEmail(true);
          return;
        }
        toast.success(t("accountCreated"));
        router.push(destination);
        router.refresh();
      }
    } catch {
      toast.error(t("signUpFailed"));
    } finally {
      setLoading(false);
    }
  };

  if (checkEmail) {
    return (
      <output className="block rounded-md border p-4 text-center text-sm">
        {t("checkEmailVerify")}
      </output>
    );
  }

  return (
    <CredentialForm onSubmit={handleSubmit} busy={loading}>
      <div className="space-y-2">
        <Label htmlFor="name">{t("name")}</Label>
        <Input
          id="name"
          type="text"
          placeholder={t("namePlaceholder")}
          value={name}
          onChange={(e) => setName(e.target.value)}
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
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="password">{t("password")}</Label>
        <Input
          id="password"
          type="password"
          placeholder={t("passwordPlaceholder")}
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          autoComplete="new-password"
        />
      </div>

      <Button type="submit" className="w-full" disabled={loading}>
        {loading && (
          <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
        )}
        {t("signUp")}
      </Button>
    </CredentialForm>
  );
}
