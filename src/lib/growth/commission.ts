/**
 * Commission on a referred customer's first payment, in cents.
 *
 * The list price caps it so taxes never earn commission; the paid amount caps it so discounts
 * are shared. Payments in another currency cannot be compared and use the list price.
 */
export function calculateCommissionCents(params: {
  listPriceCents: number;
  paidCents?: number | null;
  currency?: string | null;
  rate: number;
}): number {
  const { listPriceCents, paidCents, currency, rate } = params;
  const comparable =
    paidCents !== null && paidCents !== undefined && currency?.toLowerCase() === "usd";
  const base = comparable ? Math.min(listPriceCents, paidCents) : listPriceCents;
  return Math.max(0, Math.floor(base * rate));
}

const CODE_PATTERN = /^[a-z0-9]{4,16}$/;

/** Referral codes come from URLs and cookies; null for anything that cannot be one. */
export function parseReferralCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toLowerCase();
  return CODE_PATTERN.test(code) ? code : null;
}

export function readCookie(cookieHeader: string | null | undefined, name: string): string | null {
  for (const part of cookieHeader?.split(";") ?? []) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return null;
}
