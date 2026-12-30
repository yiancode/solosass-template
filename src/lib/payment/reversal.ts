import type { ProviderWebhookEvent } from "./types";
export function buildReversalReferenceId(
  provider: string,
  reversal: NonNullable<ProviderWebhookEvent["reversal"]>
): string {
  return `${provider}:${reversal.kind}:${reversal.reversalId}:credits`;
}
export function calculateReversalCredits(
  grantedCredits: number,
  reversal: NonNullable<ProviderWebhookEvent["reversal"]>
): number {
  if (grantedCredits <= 0) return 0;
  const a = reversal.amountCents ?? 0,
    t = reversal.totalPaidCents ?? 0;
  if (a > 0 && t > 0 && a < t)
    return Math.min(grantedCredits, Math.max(0, Math.round(grantedCredits * (a / t))));
  return grantedCredits;
}

export function collectReversalPaymentIds(
  reversal: NonNullable<ProviderWebhookEvent["reversal"]>
): string[] {
  return Array.from(
    new Set(
      [reversal.paymentId, reversal.checkoutId, reversal.orderId, reversal.transactionId].filter(
        (id): id is string => typeof id === "string" && id.length > 0
      )
    )
  );
}
