"use client";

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
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (loading || !name.trim()) return;
    setLoading(true);
    try {
      const created = await request<{ id: string }>("POST", "/api/organizations", { name });
      setActiveWorkspace(created.id);
      setName("");
      toast.success(t("created"));
      router.refresh();
    } catch (error) {
      toast.error((error as Error).message);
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
          onChange={(event) => setName(event.target.value)}
        />
        <Button
          className="bg-brand-action text-white hover:bg-brand-action/90"
          type="submit"
          disabled={loading || !name.trim()}
        >
          {t("create")}
        </Button>
      </div>
    </form>
  );
}
