import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { eq, inArray, or } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db } from "@/db";
import {
  auditLog,
  creditTransaction,
  creemPurchase,
  subscription,
  user,
  webhookEvent,
  webhookLog,
} from "@/db/schema";
import { addCredits, getBalance } from "@/lib/ai/credits";
import { handlePaymentWebhook } from "./webhook-handler";

const shouldRun = process.env.RUN_DB_INTEGRATION_TESTS === "1" && !!process.env.DATABASE_URL;
const integration = { skip: !shouldRun };
const secret = nanoid();

async function setup(t: test.TestContext) {
  process.env.CREEM_WEBHOOK_SECRET = secret;
  delete process.env.RESEND_API_KEY;
  const userId = nanoid();
  const checkoutId = `chk_${nanoid()}`;
  const orderId = `ord_${nanoid()}`;
  const transactionId = `txn_${nanoid()}`;
  const match = or(
    eq(creemPurchase.checkoutId, checkoutId),
    eq(creemPurchase.orderId, orderId),
    eq(creemPurchase.transactionId, transactionId)
  );
  const purchases = () => db.select().from(creemPurchase).where(match);
  async function purchase() {
    const rows = await purchases();
    assert.equal(rows.length, 1);
    return rows[0];
  }
  const eventIds: string[] = [];
  await db.insert(user).values({ id: userId, name: "Buyer", email: `${userId}@example.test` });
  t.after(async () => {
    await db.delete(webhookLog).where(inArray(webhookLog.eventId, eventIds));
    await db.delete(webhookEvent).where(inArray(webhookEvent.eventId, eventIds));
    await db.delete(auditLog).where(eq(auditLog.actorId, userId));
    await db.delete(creemPurchase).where(match);
    await db.delete(user).where(eq(user.id, userId));
  });
  await addCredits(userId, 100, "register_gift", "Keep these credits");
  const checkout = {
    id: checkoutId,
    order: { id: orderId, status: "paid", amount_paid: 1900, currency: "usd" },
    metadata: { userId, planKey: "pro", interval: "monthly", purchaseKind: "pro_pass" },
  };
  const refund = { id: nanoid(), refund_amount: 1900, order: orderId };
  async function send(eventType: string, object: object, signature?: string, id = nanoid()) {
    eventIds.push(id);
    const body = JSON.stringify({ id, eventType, object });
    const digest = signature ?? createHmac("sha256", secret).update(body).digest("hex");
    const request = new Request("https://example.test/api/webhooks/creem", {
      method: "POST",
      body,
      headers: digest ? { "creem-signature": digest } : {},
    });
    const response = await handlePaymentWebhook("creem", request);
    assert.equal(response.status, signature === undefined ? 200 : 400);
    return response.json();
  }
  const pay = (object: object = checkout) => send("checkout.completed", object);
  const passes = () => db.select().from(subscription).where(eq(subscription.userId, userId));
  const transactions = () =>
    db.select().from(creditTransaction).where(eq(creditTransaction.userId, userId));
  return {
    userId,
    checkout,
    refund,
    send,
    pay,
    passes,
    transactions,
    eventIds,
    purchase,
    purchases,
    transactionId,
  };
}

test("fresh concurrent Creem checkouts create one pass and one grant", integration, async (t) => {
  const { userId, pay, passes, transactions, purchase, send, checkout } = await setup(t);
  await Promise.all(Array.from({ length: 8 }, () => pay()));
  const eventId = nanoid();
  await send("checkout.completed", checkout, undefined, eventId);
  assert.equal((await send("checkout.completed", checkout, undefined, eventId)).duplicate, true);
  assert.equal((await purchase()).status, "paid");
  assert.equal(await getBalance(userId), 2100);
  assert.equal((await passes()).length, 1);
  assert.equal((await transactions()).filter((row) => row.type === "subscription_grant").length, 1);
});

test(
  "early refund with metadata leaves gifts alone and cancels the pass on arrival",
  integration,
  async (t) => {
    const { userId, checkout, refund, send, pay, passes } = await setup(t);
    await send("refund.created", { ...refund, checkout });
    assert.equal(await getBalance(userId), 100);
    await pay();
    assert.equal(await getBalance(userId), 100);
    assert.equal((await passes())[0]?.status, "canceled");
  }
);

test("order-only refund before checkout is applied on arrival", integration, async (t) => {
  const { userId, refund, send, pay, passes, purchase, checkout } = await setup(t);
  await send("refund.created", refund);
  await send("refund.created", refund);
  const pending = await purchase();
  assert.equal(pending.status, "refund_pending");
  assert.equal(pending.orderId, refund.order);
  assert.equal(pending.checkoutId, null);
  assert.deepEqual(
    pending.pendingReversals.map((item) => item.reversalId),
    [refund.id]
  );
  await pay();
  const applied = await purchase();
  assert.equal(applied.checkoutId, checkout.id);
  assert.equal(applied.status, "refunded");
  assert.deepEqual(applied.pendingReversals, []);
  assert.equal(await getBalance(userId), 100);
  assert.equal((await passes())[0]?.status, "canceled");
});

test(
  "duplicate refunds after payment reverse only the purchase batch once",
  integration,
  async (t) => {
    const { userId, refund, send, pay, passes, transactions, purchase } = await setup(t);
    await pay();
    await Promise.all(Array.from({ length: 6 }, () => send("refund.created", refund)));
    assert.equal(await getBalance(userId), 100);
    assert.equal((await passes())[0]?.status, "canceled");
    assert.deepEqual(
      (await transactions()).filter((row) => row.type === "refund").map((row) => row.amount),
      [-2000]
    );
    const row = await purchase();
    assert.equal(row.refundedAmountCents, 1900);
    assert.equal(row.status, "refunded");
  }
);

test("concurrent checkout and order-only refund converge", integration, async (t) => {
  const { userId, refund, send, pay, passes, purchase } = await setup(t);
  await Promise.all([pay(), send("refund.created", refund)]);
  assert.equal(await getBalance(userId), 100);
  assert.equal((await passes())[0]?.status, "canceled");
  assert.equal((await purchase()).status, "refunded");
});

test(
  "credit pack records checkout and order, then refunds by order alone",
  integration,
  async (t) => {
    const { userId, refund, send, pay, passes, purchase, checkout } = await setup(t);
    await pay({ ...checkout, metadata: { userId, planKey: "credits_500" } });
    assert.equal(await getBalance(userId), 600);
    const row = await purchase();
    assert.equal(row.checkoutId, checkout.id);
    assert.equal(row.orderId, refund.order);
    assert.equal(row.status, "paid");
    await send("refund.created", refund);
    assert.equal(await getBalance(userId), 100);
    assert.equal((await purchase()).status, "refunded");
    assert.equal((await passes()).length, 0);
  }
);

for (const [status, amount, balance] of [
  ["paid", 0, 2100],
  ["partially_refunded", 950, 1100],
  ["refunded", 1900, 100],
] as const) {
  test(
    `new checkout event only fills missing identifiers on a ${status} purchase`,
    integration,
    async (t) => {
      const { userId, refund, send, pay, passes, purchase, checkout, transactionId } =
        await setup(t);
      await pay();
      if (amount) await send("refund.created", { ...refund, refund_amount: amount });
      const before = await purchase();
      assert.equal(before.status, status);
      assert.equal(before.refundedAmountCents, amount);
      assert.equal(before.amountCents, 1900);
      assert.equal(before.currency, "USD");
      assert.ok(before.paidAt);
      assert.equal(before.transactionId, null);
      const originalPasses = await passes();
      await pay({
        ...checkout,
        order: {
          status: "paid",
          id: nanoid(),
          amount_paid: 9900,
          currency: "eur",
          transaction: { id: transactionId },
        },
      });
      await pay({ ...checkout, transaction: nanoid() });
      assert.deepEqual(await purchase(), { ...before, transactionId });
      assert.deepEqual(await passes(), originalPasses);
      assert.equal(await getBalance(userId), balance);
    }
  );
}

test(
  "checkout joins separate order and checkout refunds without double counting",
  integration,
  async (t) => {
    const { userId, refund, send, pay, purchase, checkout } = await setup(t);
    const first = { ...refund, refund_amount: 950 };
    await send("refund.created", first);
    await send("refund.created", { id: nanoid(), refund_amount: 950, checkout_id: checkout.id });
    await pay();
    await send("refund.created", first);
    assert.equal(await getBalance(userId), 100);
    const row = await purchase();
    assert.equal(row.status, "refunded");
    assert.equal(row.refundedAmountCents, 1900);
    assert.deepEqual(row.pendingReversals, []);
  }
);

test("transaction-only dispute before checkout cancels the pass", integration, async (t) => {
  const { userId, send, pay, passes, purchase, checkout, transactionId } = await setup(t);
  await send("dispute.created", { id: nanoid(), amount: 1900, transaction: transactionId });
  assert.equal((await purchase()).status, "refund_pending");
  await pay({ ...checkout, transaction_id: transactionId });
  assert.equal((await purchase()).status, "refunded");
  assert.equal((await passes())[0]?.status, "canceled");
  assert.equal(await getBalance(userId), 100);
});

test(
  "checkout-only refund finds a legacy grant before the purchase table existed",
  integration,
  async (t) => {
    const { userId, send, checkout, purchase } = await setup(t);
    await addCredits(userId, 500, "purchase", "legacy", {
      referenceId: `creem:checkout:${checkout.id}:credits`,
    });
    await send("refund.created", { id: nanoid(), checkout: checkout.id, refund_amount: 500 });
    assert.equal((await purchase()).status, "refunded");
    assert.equal(await getBalance(userId), 100);
  }
);

test("invalid and missing Creem signatures write nothing", integration, async (t) => {
  const { checkout, send, eventIds, passes, purchases, transactions } = await setup(t);
  for (const signature of ["", "00".repeat(32)]) {
    await send("checkout.completed", checkout, signature);
  }
  assert.deepEqual(
    await db.select().from(webhookEvent).where(inArray(webhookEvent.eventId, eventIds)),
    []
  );
  assert.deepEqual(
    await db.select().from(webhookLog).where(inArray(webhookLog.eventId, eventIds)),
    []
  );
  assert.deepEqual(await passes(), []);
  assert.deepEqual(await purchases(), []);
  assert.deepEqual(
    (await transactions()).map((row) => row.type),
    ["register_gift"]
  );
});

test(
  "concurrent copies of one Creem event acknowledge the completed attempt",
  integration,
  async (t) => {
    const { userId, send, checkout, passes, purchase } = await setup(t);
    const eventId = nanoid();
    const responses = await Promise.all(
      Array.from({ length: 6 }, () => send("checkout.completed", checkout, undefined, eventId))
    );
    assert.equal(responses.filter((r) => r.duplicate).length, 5);
    assert.equal((await purchase()).status, "paid");
    assert.equal((await passes()).length, 1);
    assert.equal(await getBalance(userId), 2100);
  }
);

test("a resend cannot consume another order's pending refund", integration, async (t) => {
  const first = await setup(t);
  const other = await setup(t);
  await first.pay();
  const original = await first.purchase();
  await other.send("refund.created", other.refund);
  await first.pay({ ...first.checkout, order: other.checkout.order });
  assert.deepEqual(await first.purchase(), original);
  assert.equal((await other.purchase()).status, "refund_pending");
  await other.pay();
  assert.equal((await other.purchase()).status, "refunded");
  assert.equal(await getBalance(other.userId), 100);
  assert.equal(await getBalance(first.userId), 2100);
});

test("a partial refund rounded to zero credits still counts only once", integration, async (t) => {
  const { userId, refund, send, pay, purchase, checkout } = await setup(t);
  await pay({ ...checkout, metadata: { userId, planKey: "credits_500" } });
  const partial = { ...refund, refund_amount: 1 };
  await send("refund.created", partial);
  await send("refund.created", partial);
  assert.equal((await purchase()).refundedAmountCents, 1);
  assert.equal(await getBalance(userId), 600);
});

test(
  "a resend supplies the missing order and applies its pending refund",
  integration,
  async (t) => {
    const { userId, checkout, pay, refund, send, purchases, purchase } = await setup(t);
    await pay({ ...checkout, order: { status: "paid", amount_paid: 1900, currency: "usd" } });
    const original = await purchase();
    assert.equal(original.orderId, null);
    await send("refund.created", refund);
    assert.equal((await purchases()).length, 2);
    await pay();
    const applied = await purchase();
    assert.equal(applied.id, original.id);
    assert.equal(applied.orderId, refund.order);
    assert.equal(applied.status, "refunded");
    assert.equal(await getBalance(userId), 100);
  }
);
