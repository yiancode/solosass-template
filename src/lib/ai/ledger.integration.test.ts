import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import { coupon, couponRedemption } from "@/db/schema/coupons";
import { creditAccount, creditBatch, creditTransaction } from "@/db/schema/credits";
import {
  addCredits,
  expireCreditBatch,
  getBalance,
  holdCredits,
  revokeCredits,
  settleCredits,
  settleCreditsInTransaction,
} from "./credits";
import { redeemCoupon } from "./redeem";

const skip = process.env.RUN_DB_INTEGRATION_TESTS !== "1" || !process.env.DATABASE_URL;

async function wallet(t: import("node:test").TestContext, amount = 100) {
  const id = `itest_${nanoid()}`;
  await db.insert(user).values({ id, name: "Test", email: `${id}@example.test` });
  t.after(() => db.delete(user).where(eq(user.id, id)));
  if (amount) await addCredits(id, amount, "purchase", "test seed");
  return id;
}

async function checkWallet(id: string, balance: number, spent: number) {
  const [account] = await db.select().from(creditAccount).where(eq(creditAccount.userId, id));
  const batches = await db.select().from(creditBatch).where(eq(creditBatch.userId, id));
  const events = await db.select().from(creditTransaction).where(eq(creditTransaction.userId, id));
  assert.equal(account.balance, balance);
  assert.equal(account.lifetimeSpent, spent);
  assert.equal(
    batches.reduce((n, b) => n + b.remaining, 0),
    balance
  );
  assert.equal(
    events.reduce((n, b) => n + b.amount, 0),
    balance
  );
  assert.ok(batches.every((b) => b.remaining >= 0 && b.remaining <= b.originalAmount));
}

test(
  "replayed overage collects one difference and ignores late cancellation",
  { skip },
  async (t) => {
    const id = await wallet(t);
    const hold = await holdCredits(id, 5, "reserve");
    const results = await Promise.all(
      Array.from({ length: 4 }, () => settleCredits({ ...hold }, 15, "finish"))
    );
    assert.deepEqual(results, [15, 15, 15, 15]);
    await checkWallet(id, 85, 15);
    assert.equal(await settleCredits(hold, 0, "late cancellation"), 15);
    await checkWallet(id, 85, 15);
  }
);

test("first settlement wins for full, partial and canceled holds", { skip }, async (t) => {
  const id = await wallet(t);
  for (const charge of [10, 4, 0]) {
    const hold = await holdCredits(id, 10, "reserve");
    assert.equal(await settleCredits(hold, charge, "finish"), charge);
    assert.equal(await settleCredits(hold, charge === 0 ? 20 : 0, "late"), charge);
  }
  await checkWallet(id, 86, 14);
});

test("an uncollectible overage cannot consume a later purchase", { skip }, async (t) => {
  const id = await wallet(t, 5);
  const hold = await holdCredits(id, 5, "reserve");
  assert.equal(await settleCredits(hold, 20, "finish"), 5);
  await addCredits(id, 20, "purchase", "new pack");
  assert.equal(await settleCredits(hold, 20, "replay"), 5);
  await checkWallet(id, 20, 5);
});

test("zero balance reversal is final even after a later top up", { skip }, async (t) => {
  const id = await wallet(t, 0);
  const referenceId = nanoid();
  await revokeCredits(id, 5, "refund", { referenceId });
  await addCredits(id, 25, "purchase", "new pack");
  assert.deepEqual(await revokeCredits(id, 5, "retry", { referenceId }), {
    revoked: 0,
    alreadyProcessed: true,
  });
  assert.equal(await getBalance(id), 25);
});

test("two expiry jobs and a late return cannot recreate expired credits", { skip }, async (t) => {
  const id = await wallet(t, 50);
  const hold = await holdCredits(id, 15, "reserve");
  const batchId = hold.deductions[0].batchId;
  const now = new Date();
  await db.update(creditBatch).set({ expiresAt: now }).where(eq(creditBatch.id, batchId));
  await addCredits(id, 25, "purchase", "other pack");
  const expired = await Promise.all([
    expireCreditBatch(id, batchId, now),
    expireCreditBatch(id, batchId, now),
  ]);
  assert.deepEqual(
    expired.sort((a, b) => a - b),
    [0, 35]
  );
  await checkWallet(id, 25, 15);
  await settleCredits(hold, 0, "returned after expiration");
  await checkWallet(id, 25, 0);
  assert.equal(await expireCreditBatch(id, batchId, new Date()), 0);
});

test(
  "coupon claims serialize by code and respect per-user and global limits",
  { skip },
  async (t) => {
    const users = await Promise.all([wallet(t, 0), wallet(t, 0), wallet(t, 0)]);
    const id = nanoid(),
      code = id.toUpperCase();
    await db.insert(coupon).values({ id, code, credits: 11, maxUses: 2 });
    t.after(() => db.delete(coupon).where(eq(coupon.id, id)));
    const same = await Promise.all(Array.from({ length: 6 }, () => redeemCoupon(users[0], code)));
    assert.equal(same.filter((r) => r.credits === 11).length, 1);
    const last = await Promise.all(users.slice(1).map((uid) => redeemCoupon(uid, code)));
    assert.equal(last.filter((r) => r.credits === 11).length, 1);
    assert.equal((await db.select().from(coupon).where(eq(coupon.id, id)))[0].usedCount, 2);
    assert.equal(
      (await db.select().from(couponRedemption).where(eq(couponRedemption.couponId, id))).length,
      2
    );
    await checkWallet(users[0], 11, 0);
    assert.equal((await getBalance(users[1])) + (await getBalance(users[2])), 11);
  }
);

test("failed credit grant rolls back coupon count and claim", { skip }, async (t) => {
  const uid = await wallet(t);
  const id = nanoid(),
    code = id.toUpperCase();
  await db.insert(coupon).values({ id, code, credits: 11, maxUses: 1 });
  t.after(() => db.delete(coupon).where(eq(coupon.id, id)));
  // Simulate an existing ledger reference without a corresponding redemption.
  await addCredits(uid, 1, "purchase", "conflict fixture", { referenceId: `coupon:${id}:${uid}` });
  await assert.rejects(redeemCoupon(uid, code));
  assert.equal((await db.select().from(coupon).where(eq(coupon.id, id)))[0].usedCount, 0);
  assert.equal(
    (await db.select().from(couponRedemption).where(eq(couponRedemption.couponId, id))).length,
    0
  );
  await checkWallet(uid, 101, 0);
});

test(
  "a failed chat write also rolls back its charge, then a cancellation can close the hold",
  { skip },
  async (t) => {
    const id = await wallet(t);
    const hold = await holdCredits(id, 30, "reserve");
    await assert.rejects(
      db.transaction(async (tx) => {
        await settleCreditsInTransaction(tx, hold, 5, "answer");
        throw new Error("injected message failure");
      }),
      /injected message failure/
    );
    await checkWallet(id, 70, 30);
    assert.equal(await settleCredits(hold, 0, "canceled"), 0);
    await checkWallet(id, 100, 0);
  }
);

test(
  "free completion works before the first grant and cannot be charged on replay",
  { skip },
  async (t) => {
    const id = await wallet(t, 0);
    const hold = await holdCredits(id, 0, "free");
    assert.equal(await settleCredits(hold, 0, "done"), 0);
    await addCredits(id, 20, "purchase", "later");
    assert.equal(await settleCredits(hold, 10, "late"), 0);
    await checkWallet(id, 20, 0);
  }
);

test(
  "batch-scoped reversal only revokes the refunded purchase batch and preserves gift credits",
  { skip },
  async (t) => {
    const id = await wallet(t, 0);
    await addCredits(id, 100, "register_gift", "welcome gift", {
      referenceId: `reg:${id}`,
    });
    const purchaseRef = `creem:checkout:chk_${nanoid()}:credits`;
    await addCredits(id, 500, "purchase", "credit pack", {
      referenceId: purchaseRef,
    });
    const [grantTx] = await db
      .select({ batchId: creditTransaction.batchId })
      .from(creditTransaction)
      .where(eq(creditTransaction.referenceId, purchaseRef));
    assert.ok(grantTx?.batchId);

    // Spend 250 credits
    const hold = await holdCredits(id, 250, "usage");
    await settleCredits(hold, 250, "usage settled");

    // Refund the 500-credit purchase scoped strictly to its grant batch
    const [purchaseBatchBefore] = await db
      .select()
      .from(creditBatch)
      .where(eq(creditBatch.id, grantTx.batchId));
    const expectedRevoked = purchaseBatchBefore.remaining;
    const revRef = `creem:refund:ref_${nanoid()}:credits`;
    const first = await revokeCredits(id, 500, "refund processed", {
      referenceId: revRef,
      type: "refund",
      batchIds: [grantTx.batchId],
    });
    assert.deepEqual(first, { revoked: expectedRevoked, alreadyProcessed: false });

    // Replaying the same refund is strictly idempotent
    const replay = await revokeCredits(id, 500, "refund replay", {
      referenceId: revRef,
      type: "refund",
      batchIds: [grantTx.batchId],
    });
    assert.deepEqual(replay, { revoked: 0, alreadyProcessed: true });

    // Purchase batch is now 0, and remaining balance equals untouched non-purchase credits
    const [purchaseBatchAfter] = await db
      .select()
      .from(creditBatch)
      .where(eq(creditBatch.id, grantTx.batchId));
    assert.equal(purchaseBatchAfter.remaining, 0);
    await checkWallet(id, 600 - 250 - expectedRevoked, 250);
  }
);
