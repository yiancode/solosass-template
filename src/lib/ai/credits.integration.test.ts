import assert from "node:assert/strict";
import test from "node:test";
import { eq, sql } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import { creditAccount, creditBatch } from "@/db/schema/credits";
import { addCredits, deductCredits, getBalance } from "./credits";

const shouldRun = process.env.RUN_DB_INTEGRATION_TESTS === "1" && !!process.env.DATABASE_URL;

test("concurrent credit deduction only succeeds once", { skip: !shouldRun }, async (t) => {
  try {
    await db.execute(sql`select 1`);
  } catch (error) {
    t.skip(`database is not ready for integration tests: ${(error as Error).message}`);
    return;
  }

  const userId = `itest_${nanoid()}`;
  const email = `${userId}@example.test`;

  await db.insert(user).values({
    id: userId,
    name: "Integration Test User",
    email,
    emailVerified: true,
  });

  try {
    await addCredits(userId, 100, "admin_adjust", "integration seed");

    const [first, second] = await Promise.allSettled([
      deductCredits(userId, 80, "concurrency test #1"),
      deductCredits(userId, 80, "concurrency test #2"),
    ]);

    const successCount = [first, second].filter((r) => r.status === "fulfilled").length;
    const failureCount = [first, second].filter((r) => r.status === "rejected").length;
    assert.equal(successCount, 1);
    assert.equal(failureCount, 1);

    const balance = await getBalance(userId);
    assert.equal(balance, 20);

    const [account] = await db
      .select({
        balance: creditAccount.balance,
        lifetimeEarned: creditAccount.lifetimeEarned,
        lifetimeSpent: creditAccount.lifetimeSpent,
      })
      .from(creditAccount)
      .where(eq(creditAccount.userId, userId));

    assert.ok(account);
    assert.equal(account.balance, 20);
    assert.equal(account.lifetimeEarned, 100);
    assert.equal(account.lifetimeSpent, 80);

    const batches = await db
      .select({
        remaining: creditBatch.remaining,
      })
      .from(creditBatch)
      .where(eq(creditBatch.userId, userId));

    const totalRemaining = batches.reduce((sum, batch) => sum + batch.remaining, 0);
    assert.equal(totalRemaining, 20);
  } finally {
    await db.delete(user).where(eq(user.id, userId));
  }
});
