interface CreditPackLike {
  key: string;
  credits: number;
  expiryDays?: number;
}

interface WebhookConfigLike {
  creditPacks: ReadonlyArray<CreditPackLike>;
}

export function resolveCreditPackFromMetadata(
  metadata: Record<string, string> | null | undefined,
  config: WebhookConfigLike
) {
  const planKey = metadata?.planKey;
  if (!planKey) return null;

  return config.creditPacks.find((p) => p.key === planKey) ?? null;
}
