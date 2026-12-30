import { pathToFileURL } from "node:url";

/** Reject redirects, partial success, old probes and Next.js errors served with HTTP 200. */
export async function checkRelease(origin, { healthOnly = false, request = fetch } = {}) {
  async function get(path, type) {
    const res = await request(new URL(path, origin), {
      redirect: "manual",
      signal: AbortSignal.timeout(4000),
      cache: "no-store",
    });
    if (res.status !== 200 || res.headers.get("content-type")?.split(";")[0] !== type) {
      throw new Error(`Unexpected response for ${path} (HTTP ${res.status})`);
    }
    return res;
  }
  const health = await (await get("/api/health?strict=1", "application/json")).json();
  if (health?.data?.status !== "ok" || health.data.schema !== "ok") {
    throw new Error("Schema readiness was not confirmed");
  }
  if (healthOnly) return;
  const html = await (await get("/", "text/html")).text();
  if (
    !/<html[\s>]/i.test(html) ||
    !/<body[\s>]/i.test(html) ||
    /__next_error__|NEXT_HTTP_ERROR_FALLBACK|data-nextjs-error/i.test(html)
  ) {
    throw new Error("Homepage did not render");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await checkRelease(`http://127.0.0.1:${process.env.PORT || 3000}`, {
    healthOnly: process.argv.includes("--health-only"),
  });
}
