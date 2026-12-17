"use client";

import { useEffect } from "react";

/** Reports `?ref=CODE` to the server, then drops it from the URL so it is not shared onwards. */
export function ReferralTracker() {
  useEffect(() => {
    const url = new URL(window.location.href);
    const code = url.searchParams.get("ref");
    if (!code) return;
    url.searchParams.delete("ref");
    window.history.replaceState(window.history.state, "", url);
    void fetch("/api/referrals/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
      keepalive: true,
    }).catch(() => {});
  }, []);

  return null;
}
