"use client";

import { useTranslations } from "next-intl";
import { useCallback } from "react";

const KNOWN_ERRORS = [
  "not_found",
  "forbidden",
  "last_owner",
  "already_member",
  "invite_invalid",
  "invite_wrong_email",
  "limit_reached",
  "rate_limited",
  "invalid",
] as const;

/** Call a workspace API; rejects with a message that is already translated. */
export function useOrganizationRequest() {
  const t = useTranslations("team.errors");
  return useCallback(
    async <T>(method: "GET" | "POST" | "PATCH" | "DELETE", url: string, body?: unknown) => {
      const res = await fetch(url, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      }).catch(() => null);
      const payload = await res?.json().catch(() => null);
      if (!res?.ok) {
        throw new Error(t(KNOWN_ERRORS.find((code) => code === payload?.code) ?? "unknown"));
      }
      return payload.data as T;
    },
    [t]
  );
}
