/**
 * Best-effort client IP from proxy headers.
 *
 * These headers are only trustworthy behind a proxy that overwrites them (Vercel, Cloudflare,
 * nginx with `proxy_set_header`), so use the result for throttling and logs, never for auth.
 */
export function getClientIp(headers: Headers): string | null {
  return (
    headers.get("cf-connecting-ip") ??
    headers.get("x-real-ip") ??
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    null
  );
}
