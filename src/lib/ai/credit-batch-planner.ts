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

/**
 * Undo part of a deduction. Credits return in reverse order, so what stays spent is still what
 * FIFO would have spent: the earliest-expiring credits.
 */
export function planBatchReturns(
  deductions: PlannedDeduction[],
  amount: number
): PlannedDeduction[] {
  return planBatchDeductions(
    deductions.toReversed().map((item) => ({ id: item.batchId, remaining: item.amount })),
    amount
  );
}

/**
 * Plan as much deduction as possible from an explicitly selected set of batches.
 * Used for purchase-scoped refund clawbacks so unrelated batches (e.g. signup bonus) stay untouched.
 */
export function planBatchScopedDeduction(
  batches: CreditBatchLike[],
  amount: number
): PlannedDeduction[] {
  if (amount <= 0) return [];
  let remaining = amount;
  const plan: PlannedDeduction[] = [];
  for (const batch of batches) {
    if (remaining <= 0) break;
    if (batch.remaining <= 0) continue;
    const take = Math.min(batch.remaining, remaining);
    plan.push({ batchId: batch.id, amount: take });
    remaining -= take;
  }
  return plan;
}
