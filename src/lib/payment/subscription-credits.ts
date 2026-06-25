export function subscriptionCreditReference(
  provider: "stripe" | "creem",
  providerId: string,
  periodStart: Date | null,
  periodEnd: Date | null
) {
  const start = periodStart?.toISOString() ?? "unknown-start";
  const end = periodEnd?.toISOString() ?? "unknown-end";
  return `subscription:${provider}:${providerId}:${start}:${end}`;
}
