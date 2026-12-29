/** A required credential is missing. Distinct from a bad signature: this one is our fault. */
export class PaymentConfigError extends Error {
  constructor(variable: string) {
    super(/^[A-Z0-9_]+$/.test(variable) ? `Missing ${variable}` : variable);
    this.name = "PaymentConfigError";
  }
}

export function resolvePaymentAppUrl(env: NodeJS.ProcessEnv = process.env): string {
  const raw = (env.NEXT_PUBLIC_APP_URL ?? env.APP_URL)?.trim();
  if (raw) {
    try {
      const u = new URL(raw);
      if (u.protocol === "http:" || u.protocol === "https:") return raw.replace(/\/+$/, "");
    } catch {}
  }
  if (env.NODE_ENV !== "production") return "http://localhost:3000";
  throw new PaymentConfigError("NEXT_PUBLIC_APP_URL must be configured in production");
}

export function requirePaymentEnv(variable: string): string {
  const value = process.env[variable];
  if (!value) throw new PaymentConfigError(variable);
  return value;
}

/** Minimal JSON-over-REST client shared by the SDK-free gateways. */
export async function paymentRequest<T>(
  url: string,
  init: { method: string; headers: Record<string, string>; body?: unknown }
): Promise<T> {
  const res = await fetch(url, {
    method: init.method,
    headers: { Accept: "application/json", "Content-Type": "application/json", ...init.headers },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 500);
    throw new Error(`${init.method} ${new URL(url).pathname} failed with ${res.status}: ${detail}`);
  }
  return (await res.json()) as T;
}

/** Parse a gateway timestamp; null for anything missing or malformed. */
export function parseDate(value: unknown): Date | null {
  if (typeof value !== "string" || !value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Keep only primitive metadata values, as strings. */
export function normalizeMetadata(value: unknown): Record<string, string> {
  if (typeof value !== "object" || value === null) return {};
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, item]) => ["string", "number", "boolean"].includes(typeof item))
      .map(([key, item]) => [key, String(item)])
  );
}

/** Metadata attached to every checkout so webhooks can be tied back to a user and plan. */
export function checkoutMetadata(params: {
  userId: string;
  planKey: string;
  interval?: string;
  organizationId?: string;
  /** Marks special purchases, e.g. "pro_pass" for a one-time Pro pass */
  purchaseKind?: string;
}): Record<string, string> {
  return {
    userId: params.userId,
    planKey: params.planKey,
    ...(params.interval && { interval: params.interval }),
    ...(params.purchaseKind && { purchaseKind: params.purchaseKind }),
    ...(params.organizationId && { organizationId: params.organizationId }),
  };
}
