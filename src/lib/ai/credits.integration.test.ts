import assert from "node:assert/strict";
import test from "node:test";
import { eq, sql } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import { creditAccount, creditBatch } from "@/db/schema/credits";
import { addCredits, deductCredits, getBalance, holdCredits, settleCredits } from "./credits";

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

test("settling a hold returns unused credits to their batches", { skip: !shouldRun }, async (t) => {
  const userId = `itest_${nanoid()}`;
  await db.insert(user).values({ id: userId, name: "Hold", email: `${userId}@example.test` });
  t.after(() => db.delete(user).where(eq(user.id, userId)));

  await addCredits(userId, 30, "subscription_grant", "expires first", { expiryDays: 5 });
  await addCredits(userId, 100, "purchase", "expires later", { expiryDays: 365 });
  const batches = async () =>
    (
      await db
        .select({ remaining: creditBatch.remaining })
        .from(creditBatch)
        .where(eq(creditBatch.userId, userId))
        .orderBy(creditBatch.expiresAt)
    ).map((batch) => batch.remaining);

  const hold = await holdCredits(userId, 80, "hold");
  assert.deepEqual(await batches(), [0, 50]);
  assert.equal(await settleCredits(hold, 10, "settle"), 10);
  assert.deepEqual(await batches(), [20, 100]);
  assert.equal(await getBalance(userId), 120);

  await settleCredits(hold, 10, "settle again");
  assert.deepEqual(await batches(), [20, 100]);
  assert.equal(await getBalance(userId), 120);

  // The estimate was too low: the difference is collected if the balance covers it.
  const low = await holdCredits(userId, 5, "hold");
  assert.equal(await settleCredits(low, 25, "settle"), 25);
  assert.equal(await getBalance(userId), 95);
  const broke = await holdCredits(userId, 95, "hold");
  assert.equal(await settleCredits(broke, 200, "settle"), 95);
  assert.equal(await getBalance(userId), 0);
});
