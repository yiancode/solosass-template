import type { PaymentProviderName } from "./provider-names";

/** Plan credits are granted monthly and lapse shortly after the next grant. */
export const SUBSCRIPTION_CREDIT_EXPIRY_DAYS = 35;

/**
 * Idempotency key for one credit grant.
 *
 * @param month - months into the billing period; yearly plans get one grant for each
 */
export function subscriptionCreditReference(
  provider: PaymentProviderName,
  providerId: string,
  periodStart: Date | null,
  periodEnd: Date | null,
  month = 0
) {
  const start = periodStart?.toISOString() ?? "unknown-start";
  const end = periodEnd?.toISOString() ?? "unknown-end";
  const reference = `subscription:${provider}:${providerId}:${start}:${end}`;
  return month > 0 ? `${reference}:m${month}` : reference;
}

/** Whole calendar months elapsed since the period started. */
export function monthsIntoPeriod(periodStart: Date, now: Date): number {
  const months =
    (now.getUTCFullYear() - periodStart.getUTCFullYear()) * 12 +
    (now.getUTCMonth() - periodStart.getUTCMonth());
  const anniversary = new Date(periodStart);
  // Clamp to the month's last day so Jan 31 renews on Feb 28, not Mar 3.
  anniversary.setUTCDate(1);
  anniversary.setUTCMonth(anniversary.getUTCMonth() + months);
  const lastDay = new Date(
    Date.UTC(anniversary.getUTCFullYear(), anniversary.getUTCMonth() + 1, 0)
  ).getUTCDate();
  anniversary.setUTCDate(Math.min(periodStart.getUTCDate(), lastDay));
  return Math.max(0, anniversary > now ? months - 1 : months);
}
