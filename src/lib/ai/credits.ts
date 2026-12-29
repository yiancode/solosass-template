import { and, asc, eq, gt, gte, isNull, or, sql } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db } from "@/db";
import { creditAccount, creditBatch, creditTransaction } from "@/db/schema/credits";
import {
  type PlannedDeduction,
  planBatchDeductions,
  planBatchReturns,
} from "./credit-batch-planner";

type CreditSource =
  | "purchase"
  | "subscription_grant"
  | "register_gift"
  | "admin_adjust"
  | "refund"
  | "referral_bonus";

interface CreditOptions {
  expiryDays?: number;
  referenceId?: string;
}

function normalizeCreditOptions(
  expiryDaysOrOptions?: number | CreditOptions,
  referenceId?: string
): CreditOptions {
  if (typeof expiryDaysOrOptions === "object") {
    return expiryDaysOrOptions;
  }

  return {
    expiryDays: expiryDaysOrOptions,
    referenceId,
  };
}

function isDuplicateReferenceError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  if (!("code" in error) || error.code !== "23505") {
    // Drizzle wraps driver errors; the Postgres error is the cause.
    return "cause" in error && isDuplicateReferenceError(error.cause);
  }

  const constraint =
    "constraint_name" in error
      ? error.constraint_name
      : "constraint" in error
        ? error.constraint
        : "";

  return (
    String(constraint).includes("reference_id") ||
    ("message" in error && String(error.message).includes("reference_id"))
  );
}

/**
 * Deduct credits from a user's account using FIFO batch ordering.
 * Batches are consumed in order of (expiresAt ASC, createdAt ASC).
 * Earlier-expiring credits are consumed first.
 *
 * @throws Error if insufficient credits
 */
export async function deductCredits(
  userId: string,
  amount: number,
  description: string
): Promise<PlannedDeduction[]> {
  if (amount <= 0) return [];

  return db.transaction(async (tx) => {
    // 1. Atomically reserve credits on account row to avoid concurrent overspending.
    const [updatedAccount] = await tx
      .update(creditAccount)
      .set({
        balance: sql`${creditAccount.balance} - ${amount}`,
        lifetimeSpent: sql`${creditAccount.lifetimeSpent} + ${amount}`,
        updatedAt: new Date(),
      })
      .where(and(eq(creditAccount.userId, userId), gte(creditAccount.balance, amount)))
      .returning({
        balance: creditAccount.balance,
      });

    if (!updatedAccount) {
      const [current] = await tx
        .select({ balance: creditAccount.balance })
        .from(creditAccount)
        .where(eq(creditAccount.userId, userId));
      throw new Error(`Insufficient credits: balance ${current?.balance ?? 0}, required ${amount}`);
    }

    // 2. FIFO: Get batches ordered by (expiresAt ASC NULLS LAST, createdAt ASC)
    const batches = await tx
      .select()
      .from(creditBatch)
      .where(
        and(
          eq(creditBatch.userId, userId),
          gt(creditBatch.remaining, 0),
          or(isNull(creditBatch.expiresAt), gt(creditBatch.expiresAt, new Date()))
        )
      )
      .orderBy(asc(creditBatch.expiresAt), asc(creditBatch.createdAt));

    // 3. Consume batches
    const deductionPlan = planBatchDeductions(batches, amount);
    for (const item of deductionPlan) {
      const updated = await tx
        .update(creditBatch)
        .set({
          remaining: sql`${creditBatch.remaining} - ${item.amount}`,
        })
        .where(and(eq(creditBatch.id, item.batchId), gte(creditBatch.remaining, item.amount)))
        .returning({ id: creditBatch.id });

      if (updated.length === 0) {
        throw new Error("Concurrent credit update detected, please retry");
      }
    }

    // 4. Record transaction
    await tx.insert(creditTransaction).values({
      id: nanoid(),
      userId,
      type: "ai_usage",
      amount: -amount,
      balance: updatedAccount.balance,
      description,
    });

    return deductionPlan;
  });
}

/** Credits set aside for a request whose final cost is not known yet. */
export interface CreditHold {
  id: string;
  userId: string;
  amount: number;
  /** Batches the hold was taken from, so unused credits go back where they came from */
  deductions: PlannedDeduction[];
}

/**
 * Set aside the most a request can cost. Taking it up front means concurrent requests cannot
 * spend the same credits twice.
 *
 * @throws Error if insufficient credits
 */
export async function holdCredits(
  userId: string,
  amount: number,
  description: string
): Promise<CreditHold> {
  const deductions = await deductCredits(userId, amount, description);
  return { id: nanoid(), userId, amount, deductions };
}

/**
 * Charge the actual cost of a request and return the rest of the hold. Settling with 0 cancels
 * the hold. Repeated calls have no effect.
 *
 * @returns the number of credits charged
 */
export async function settleCredits(
  hold: CreditHold,
  actual: number,
  description: string
): Promise<number> {
  if (actual > hold.amount) {
    // The estimate was too low. Collect the difference if it is there, but never fail a request
    // that has already been answered.
    try {
      await deductCredits(hold.userId, actual - hold.amount, description);
      return actual;
    } catch (error) {
      console.warn(`[Credits] Could not collect ${actual - hold.amount} extra credits:`, error);
      return hold.amount;
    }
  }

  const unused = hold.amount - Math.max(0, actual);
  if (unused === 0) return hold.amount;
  const referenceId = `hold:${hold.id}:release`;

  try {
    await db.transaction(async (tx) => {
      const [account] = await tx
        .update(creditAccount)
        .set({
          balance: sql`${creditAccount.balance} + ${unused}`,
          lifetimeSpent: sql`GREATEST(0, ${creditAccount.lifetimeSpent} - ${unused})`,
          updatedAt: new Date(),
        })
        .where(eq(creditAccount.userId, hold.userId))
        .returning({ balance: creditAccount.balance });
      if (!account) return; // account deleted meanwhile

      for (const item of planBatchReturns(hold.deductions, unused)) {
        await tx
          .update(creditBatch)
          .set({ remaining: sql`${creditBatch.remaining} + ${item.amount}` })
          .where(eq(creditBatch.id, item.batchId));
      }

      // The unique reference makes a second settlement roll back as a whole.
      await tx.insert(creditTransaction).values({
        id: nanoid(),
        userId: hold.userId,
        type: "refund",
        amount: unused,
        balance: account.balance,
        referenceId,
        description,
      });
    });
  } catch (error) {
    if (!isDuplicateReferenceError(error)) throw error;
  }
  return hold.amount - unused;
}

/**
 * Add credits to a user's account.
 * Creates a new credit batch.
 */
export async function addCredits(
  userId: string,
  amount: number,
  source: CreditSource,
  description: string,
  expiryDaysOrOptions?: number | CreditOptions,
  referenceId?: string
): Promise<boolean> {
  if (amount <= 0) return false;

  const options = normalizeCreditOptions(expiryDaysOrOptions, referenceId);

  try {
    return await db.transaction(async (tx) => {
      if (options.referenceId) {
        const [existing] = await tx
          .select({ id: creditTransaction.id })
          .from(creditTransaction)
          .where(eq(creditTransaction.referenceId, options.referenceId))
          .limit(1);

        if (existing) return false;
      }

      const expiresAt = options.expiryDays
        ? new Date(Date.now() + options.expiryDays * 24 * 60 * 60 * 1000)
        : null;

      const batchId = nanoid();

      // Create batch
      await tx.insert(creditBatch).values({
        id: batchId,
        userId,
        originalAmount: amount,
        remaining: amount,
        source,
        expiresAt,
      });

      // Update or create account atomically to avoid races.
      const [account] = await tx
        .insert(creditAccount)
        .values({
          id: nanoid(),
          userId,
          balance: amount,
          lifetimeEarned: amount,
          lifetimeSpent: 0,
        })
        .onConflictDoUpdate({
          target: creditAccount.userId,
          set: {
            balance: sql`${creditAccount.balance} + ${amount}`,
            lifetimeEarned: sql`${creditAccount.lifetimeEarned} + ${amount}`,
            updatedAt: new Date(),
          },
        })
        .returning({
          balance: creditAccount.balance,
        });

      await tx.insert(creditTransaction).values({
        id: nanoid(),
        userId,
        type: source,
        amount,
        balance: account.balance,
        batchId,
        referenceId: options.referenceId,
        description,
      });

      return true;
    });
  } catch (error) {
    if (options.referenceId && isDuplicateReferenceError(error)) return false;
    throw error;
  }
}

/**
 * Refund credits after a pre-reserved operation fails.
 * This restores spend without inflating lifetime earned.
 */
export async function refundCredits(
  userId: string,
  amount: number,
  description: string,
  referenceId?: string
): Promise<void> {
  if (amount <= 0) return;

  try {
    await db.transaction(async (tx) => {
      if (referenceId) {
        const [existing] = await tx
          .select({ id: creditTransaction.id })
          .from(creditTransaction)
          .where(eq(creditTransaction.referenceId, referenceId))
          .limit(1);

        if (existing) return;
      }

      const batchId = nanoid();

      await tx.insert(creditBatch).values({
        id: batchId,
        userId,
        originalAmount: amount,
        remaining: amount,
        source: "refund",
        expiresAt: null,
      });

      const [account] = await tx
        .insert(creditAccount)
        .values({
          id: nanoid(),
          userId,
          balance: amount,
          lifetimeEarned: 0,
          lifetimeSpent: 0,
        })
        .onConflictDoUpdate({
          target: creditAccount.userId,
          set: {
            balance: sql`${creditAccount.balance} + ${amount}`,
            lifetimeSpent: sql`GREATEST(0, ${creditAccount.lifetimeSpent} - ${amount})`,
            updatedAt: new Date(),
          },
        })
        .returning({
          balance: creditAccount.balance,
        });

      await tx.insert(creditTransaction).values({
        id: nanoid(),
        userId,
        type: "refund",
        amount,
        balance: account.balance,
        batchId,
        referenceId,
        description,
      });
    });
  } catch (error) {
    if (referenceId && isDuplicateReferenceError(error)) return;
    throw error;
  }
}

export async function revokeCredits(
  userId: string,
  maxAmount: number,
  description: string,
  options: { referenceId: string; type?: CreditSource }
): Promise<{ revoked: number; alreadyProcessed: boolean }> {
  if (maxAmount <= 0) return { revoked: 0, alreadyProcessed: false };
  try {
    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: creditTransaction.id })
        .from(creditTransaction)
        .where(eq(creditTransaction.referenceId, options.referenceId))
        .limit(1);
      if (existing) return { revoked: 0, alreadyProcessed: true };
      const [account] = await tx
        .select()
        .from(creditAccount)
        .where(eq(creditAccount.userId, userId));
      if (!account || account.balance <= 0) return { revoked: 0, alreadyProcessed: false };
      const amount = Math.min(account.balance, maxAmount);
      const [updated] = await tx
        .update(creditAccount)
        .set({ balance: sql`${creditAccount.balance} - ${amount}`, updatedAt: new Date() })
        .where(and(eq(creditAccount.userId, userId), gte(creditAccount.balance, amount)))
        .returning({ balance: creditAccount.balance });
      if (!updated) return { revoked: 0, alreadyProcessed: false };
      const batches = await tx
        .select()
        .from(creditBatch)
        .where(and(eq(creditBatch.userId, userId), gt(creditBatch.remaining, 0)))
        .orderBy(asc(creditBatch.expiresAt), asc(creditBatch.createdAt));
      let left = amount;
      for (const batch of batches) {
        if (left <= 0) break;
        const take = Math.min(left, batch.remaining);
        await tx
          .update(creditBatch)
          .set({ remaining: sql`${creditBatch.remaining} - ${take}` })
          .where(eq(creditBatch.id, batch.id));
        left -= take;
      }
      await tx.insert(creditTransaction).values({
        id: nanoid(),
        userId,
        type: options.type ?? "refund",
        amount: -amount,
        balance: updated.balance,
        description,
        referenceId: options.referenceId,
      });
      return { revoked: amount, alreadyProcessed: false };
    });
  } catch (error) {
    if (isDuplicateReferenceError(error)) return { revoked: 0, alreadyProcessed: true };
    throw error;
  }
}

/**
 * Get user's current credit balance.
 */
export async function getBalance(userId: string): Promise<number> {
  const [account] = await db
    .select({ balance: creditAccount.balance })
    .from(creditAccount)
    .where(eq(creditAccount.userId, userId));

  return account?.balance ?? 0;
}
