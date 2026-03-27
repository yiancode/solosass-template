interface CreditBatchLike {
  id: string;
  remaining: number;
}

export interface PlannedDeduction {
  batchId: string;
  amount: number;
}

/**
 * Pure FIFO planner used by deductCredits.
 * It plans how much to deduct from each batch and throws when funds are insufficient.
 */
export function planBatchDeductions(
  batches: CreditBatchLike[],
  amount: number
): PlannedDeduction[] {
  if (amount <= 0) return [];

  let remaining = amount;
  const plan: PlannedDeduction[] = [];

  for (const batch of batches) {
    if (remaining <= 0) break;
    if (batch.remaining <= 0) continue;

    const deduct = Math.min(batch.remaining, remaining);
    plan.push({ batchId: batch.id, amount: deduct });
    remaining -= deduct;
  }

  if (remaining > 0) {
    throw new Error("Insufficient credits in batches (data inconsistency)");
  }

  return plan;
}
