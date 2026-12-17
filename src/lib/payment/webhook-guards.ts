interface CreditPackLike {
  key: string;
  credits: number;
  expiryDays?: number;
}

export function resolveCreditPackFromMetadata<T extends CreditPackLike>(
  metadata: Record<string, string> | null | undefined,
  config: { creditPacks: ReadonlyArray<T> }
): T | null {
  const planKey = metadata?.planKey;
  if (!planKey) return null;

  return config.creditPacks.find((p) => p.key === planKey) ?? null;
}
