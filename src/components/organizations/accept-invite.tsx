"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { setActiveWorkspace } from "./active-workspace";
import { useOrganizationRequest } from "./use-organization-request";

/** Joining needs a click: link scanners in mail clients would otherwise consume the invite. */
export function AcceptInvite({ token }: { token: string }) {
  const t = useTranslations("team");
  const router = useRouter();
  const request = useOrganizationRequest();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAccept() {
    setLoading(true);
    setError(null);
    try {
      const joined = await request<{ organizationId: string }>(
        "POST",
        "/api/organizations/invites/accept",
        { token }
      );
      setActiveWorkspace(joined.organizationId);
      router.push("/settings/team");
    } catch (cause) {
      setError((cause as Error).message);
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <Button className="w-full" onClick={handleAccept} disabled={loading}>
        {t("acceptInvite")}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
