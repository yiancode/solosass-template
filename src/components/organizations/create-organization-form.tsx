"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { setActiveWorkspace } from "./active-workspace";
import { useOrganizationRequest } from "./use-organization-request";

export function CreateOrganizationForm() {
  const t = useTranslations("team");
  const router = useRouter();
  const request = useOrganizationRequest();
  const [errorText, setErrorText] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (loading || !name.trim()) return;
    setLoading(true);
    setErrorText("");
    try {
      const created = await request<{ id: string }>("POST", "/api/organizations", { name });
      setActiveWorkspace(created.id);
      setName("");
      toast.success(t("created"));
      router.refresh();
    } catch (error) {
      setErrorText((error as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2.5">
      <Label htmlFor="workspace-name">{t("name")}</Label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          required
          maxLength={64}
          id="workspace-name"
          disabled={loading}
          placeholder={t("namePlaceholder")}
          value={name}
          aria-invalid={!!errorText}
          aria-describedby={errorText ? "workspace-issue" : undefined}
          onChange={(event) => {
            setName(event.target.value);
            setErrorText("");
          }}
        />
        <Button
          className="bg-brand-action text-white hover:bg-brand-action/90"
          type="submit"
          disabled={loading || !name.trim()}
        >
          {loading && <Loader2 className="animate-spin" />}
          {t("create")}
        </Button>
      </div>
      {errorText && (
        <p className="form-issue" id="workspace-issue" role="alert">
          {errorText}
        </p>
      )}
    </form>
  );
}
