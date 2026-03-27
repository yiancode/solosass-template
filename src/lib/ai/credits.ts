import { and, asc, eq, gt, gte, isNull, or, sql } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db } from "@/db";
import { creditAccount, creditBatch, creditTransaction } from "@/db/schema/credits";
import { planBatchDeductions } from "./credit-batch-planner";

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
): Promise<void> {
  if (amount <= 0) return;

  await db.transaction(async (tx) => {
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

    // 3. Record transaction
    await tx.insert(creditTransaction).values({
      id: nanoid(),
      userId,
      type: "ai_usage",
      amount: -amount,
      balance: updatedAccount.balance,
      description,
    });
  });
}

/**
 * Add credits to a user's account.
 * Creates a new credit batch.
 */
export async function addCredits(
  userId: string,
  amount: number,
  source: "purchase" | "subscription_grant" | "register_gift" | "admin_adjust",
  description: string,
  expiryDays?: number
): Promise<void> {
  if (amount <= 0) return;

  await db.transaction(async (tx) => {
    const expiresAt = expiryDays ? new Date(Date.now() + expiryDays * 24 * 60 * 60 * 1000) : null;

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
      description,
    });
  });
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
