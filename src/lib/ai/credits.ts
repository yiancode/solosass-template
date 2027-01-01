import { and, asc, eq, gt, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db } from "@/db";
import { creditAccount, creditBatch, creditTransaction } from "@/db/schema/credits";
import {
  type PlannedDeduction,
  planBatchDeductions,
  planBatchReturns,
  planBatchScopedDeduction,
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
  if (!Number.isSafeInteger(amount)) throw new Error("Invalid credit amount");

  return db.transaction((tx) => debit(tx, userId, amount, description));
}

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function lockWallet(tx: Transaction, userId: string) {
  const [account] = await tx
    .select({ balance: creditAccount.balance })
    .from(creditAccount)
    .where(eq(creditAccount.userId, userId))
    .for("update");
  return account;
}

async function debit(
  tx: Transaction,
  userId: string,
  amount: number,
  description: string,
  entry: { id?: string; referenceId?: string } = {}
): Promise<PlannedDeduction[]> {
  const account = await lockWallet(tx, userId);
  if (!account && amount === 0) {
    // A free model can be used before the first paid grant.
    await tx.insert(creditTransaction).values({
      id: entry.id ?? nanoid(),
      referenceId: entry.referenceId,
      userId,
      type: "ai_usage",
      amount: 0,
      balance: 0,
      description,
    });
    return [];
  }
  if (!account || account.balance < amount) throw new InsufficientCreditsError();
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
    .orderBy(asc(creditBatch.expiresAt), asc(creditBatch.createdAt), asc(creditBatch.id));
  // Never collect a partial overage, including while expired batches await the cron.
  if (batches.reduce((sum, b) => sum + b.remaining, 0) < amount)
    throw new InsufficientCreditsError();
  const plan = planBatchDeductions(batches, amount);
  const balance = account.balance - amount;
  await tx
    .update(creditAccount)
    .set({
      balance,
      lifetimeSpent: sql`${creditAccount.lifetimeSpent} + ${amount}`,
      updatedAt: new Date(),
    })
    .where(eq(creditAccount.userId, userId));
  for (const item of plan) {
    const [updated] = await tx
      .update(creditBatch)
      .set({ remaining: sql`${creditBatch.remaining} - ${item.amount}` })
      .where(and(eq(creditBatch.id, item.batchId), gte(creditBatch.remaining, item.amount)))
      .returning({ id: creditBatch.id });
    if (!updated) throw new Error("Credit batch changed during debit");
  }
  await tx.insert(creditTransaction).values({
    id: entry.id ?? nanoid(),
    referenceId: entry.referenceId,
    userId,
    type: "ai_usage",
    amount: -amount,
    balance,
    description,
  });
  return plan;
}

class InsufficientCreditsError extends Error {
  constructor() {
    super("Insufficient credits");
  }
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
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error("Invalid hold amount");
  const id = nanoid();
  const deductions = await db.transaction((tx) =>
    debit(tx, userId, amount, description, { id, referenceId: `hold:${id}:open` })
  );
  return { id, userId, amount, deductions };
}

/**
 * The original debit is the lock and the durable completion marker. Only a real
 * difference creates another ledger entry. A retry returns the first result,
 * even when a cancellation and a successful completion disagree.
 */
export async function settleCredits(
  hold: CreditHold,
  actual: number,
  description: string
): Promise<number> {
  return db.transaction((tx) => settleCreditsInTransaction(tx, hold, actual, description));
}

/** Commit the response and its charge together when persisting a chat turn. */
export async function settleCreditsInTransaction(
  tx: Transaction,
  hold: CreditHold,
  actual: number,
  description: string
) {
  if (!Number.isSafeInteger(actual) || actual < 0) throw new Error("Invalid settlement amount");
  const { id, userId, amount } = hold;
  const prefix = `hold:${id}`;
  const adjustment = `${prefix}:adjustment`;
  const [opening] = await tx
    .select()
    .from(creditTransaction)
    .where(and(eq(creditTransaction.id, id), eq(creditTransaction.userId, userId)))
    .for("update");
  if (!opening || opening.type !== "ai_usage" || opening.amount !== -amount)
    throw new Error("Unknown credit hold");
  if (opening.referenceId === `${prefix}:settled`) {
    const [change] = await tx
      .select({ amount: creditTransaction.amount })
      .from(creditTransaction)
      .where(eq(creditTransaction.referenceId, adjustment));
    return amount - (change?.amount ?? 0);
  }
  if (opening.referenceId !== `${prefix}:open`) throw new Error("Unknown credit hold");
  let charged = actual;
  if (actual > amount) {
    try {
      await debit(tx, userId, actual - amount, description, { referenceId: adjustment });
    } catch (error) {
      // Insufficient funds is determined before any write. Database errors roll back.
      if (!(error instanceof InsufficientCreditsError)) throw error;
      charged = amount;
    }
  } else if (actual < amount) {
    const unused = amount - actual;
    const [account] = await tx
      .update(creditAccount)
      .set({
        balance: sql`${creditAccount.balance} + ${unused}`,
        lifetimeSpent: sql`GREATEST(0, ${creditAccount.lifetimeSpent} - ${unused})`,
        updatedAt: new Date(),
      })
      .where(eq(creditAccount.userId, userId))
      .returning({ balance: creditAccount.balance });
    if (!account) throw new Error("Missing credit account");
    const returns = planBatchReturns(hold.deductions, unused);
    for (const item of returns) {
      const [batch] = await tx
        .update(creditBatch)
        .set({ remaining: sql`${creditBatch.remaining} + ${item.amount}` })
        .where(
          and(
            eq(creditBatch.userId, userId),
            eq(creditBatch.id, item.batchId),
            sql`${creditBatch.remaining} + ${item.amount} <= ${creditBatch.originalAmount}`
          )
        )
        .returning({ id: creditBatch.id });
      if (!batch) throw new Error("Invalid credit return");
    }
    await tx.insert(creditTransaction).values({
      id: nanoid(),
      userId,
      type: "refund",
      amount: unused,
      balance: account.balance,
      referenceId: adjustment,
      description,
    });
    // Returning credits must not extend the original expiration date.
    const now = new Date();
    for (const item of returns) await expireLockedBatch(tx, userId, item.batchId, now);
  }
  await tx
    .update(creditTransaction)
    .set({ referenceId: `${prefix}:settled` })
    .where(eq(creditTransaction.id, id));
  return charged;
}

/** The caller holds the account lock. Re-read the batch after acquiring it. */
async function expireLockedBatch(tx: Transaction, userId: string, batchId: string, now: Date) {
  const [batch] = await tx
    .select()
    .from(creditBatch)
    .where(
      and(
        eq(creditBatch.id, batchId),
        eq(creditBatch.userId, userId),
        lte(creditBatch.expiresAt, now),
        gt(creditBatch.remaining, 0)
      )
    )
    .for("update");
  if (!batch) return 0;
  const [account] = await tx
    .update(creditAccount)
    .set({
      balance: sql`${creditAccount.balance} - ${batch.remaining}`,
      updatedAt: new Date(),
    })
    .where(and(eq(creditAccount.userId, userId), gte(creditAccount.balance, batch.remaining)))
    .returning({ balance: creditAccount.balance });
  if (!account) throw new Error("Expired batch exceeds account balance");
  await tx.update(creditBatch).set({ remaining: 0 }).where(eq(creditBatch.id, batchId));
  await tx.insert(creditTransaction).values({
    id: nanoid(),
    userId,
    type: "expiry",
    amount: -batch.remaining,
    balance: account.balance,
    batchId,
    description: `Expired ${batch.remaining} credits from batch ${batch.source}`,
  });
  return batch.remaining;
}

export async function expireCreditBatch(userId: string, batchId: string, now: Date) {
  return db.transaction(async (tx) => {
    if (!(await lockWallet(tx, userId))) return 0;
    return expireLockedBatch(tx, userId, batchId, now);
  });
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
    return await db.transaction((tx) =>
      grantCreditsInTransaction(tx, userId, amount, source, description, options)
    );
  } catch (error) {
    if (options.referenceId && isDuplicateReferenceError(error)) return false;
    throw error;
  }
}

/** Callers with related writes (e.g. coupon redemption) must commit the entire grant together. */
export async function grantCreditsInTransaction(
  tx: Transaction,
  userId: string,
  amount: number,
  source: CreditSource,
  description: string,
  options: CreditOptions
) {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error("Invalid credit grant");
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
  options: { referenceId: string; type?: CreditSource; batchIds?: string[]; recordZero?: boolean },
  executor: Pick<typeof db, "transaction"> = db
): Promise<{ revoked: number; alreadyProcessed: boolean }> {
  // A small partial refund may round to zero credits but still affect the refunded amount.
  if (maxAmount < 0 || (maxAmount === 0 && !options.recordZero)) {
    return { revoked: 0, alreadyProcessed: false };
  }
  try {
    return await executor.transaction(async (tx) => {
      // A zero reversal is also final. A later purchase must not become its target.
      const account = await lockWallet(tx, userId);
      const [existing] = await tx
        .select({ id: creditTransaction.id })
        .from(creditTransaction)
        .where(eq(creditTransaction.referenceId, options.referenceId));
      if (existing) return { revoked: 0, alreadyProcessed: true };
      const targetBatchIds = options.batchIds?.filter(Boolean);
      const cap = Math.min(account?.balance ?? 0, maxAmount);
      const batches =
        targetBatchIds !== undefined && targetBatchIds.length === 0
          ? []
          : await tx
              .select()
              .from(creditBatch)
              .where(
                and(
                  eq(creditBatch.userId, userId),
                  gt(creditBatch.remaining, 0),
                  ...(targetBatchIds ? [inArray(creditBatch.id, targetBatchIds)] : [])
                )
              )
              .orderBy(asc(creditBatch.expiresAt), asc(creditBatch.createdAt));
      const plan = planBatchScopedDeduction(batches, cap);
      const amount = plan.reduce((sum, item) => sum + item.amount, 0);
      if (!targetBatchIds && amount !== cap) {
        throw new Error("Missing credit batches for reversal");
      }
      const balance = (account?.balance ?? 0) - amount;
      if (amount > 0) {
        await tx
          .update(creditAccount)
          .set({ balance, updatedAt: new Date() })
          .where(eq(creditAccount.userId, userId));
      }
      for (const item of plan) {
        await tx
          .update(creditBatch)
          .set({ remaining: sql`${creditBatch.remaining} - ${item.amount}` })
          .where(eq(creditBatch.id, item.batchId));
      }
      await tx.insert(creditTransaction).values({
        id: nanoid(),
        userId,
        type: options.type ?? "refund",
        amount: -amount,
        balance,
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
