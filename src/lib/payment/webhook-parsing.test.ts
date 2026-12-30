import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { after, before, test } from "node:test";
import { CreemProvider } from "./creem";
import { DodoProvider } from "./dodo";
import { PaymentConfigError } from "./http";
import { PolarProvider } from "./polar";
import { InvalidSignatureError, verifyStandardWebhook } from "./signatures";

const key = randomBytes(24);
const STANDARD_SECRET = `whsec_${key.toString("base64")}`;
const LEGACY_SECRET = "polar_legacy_secret";
const CREEM_SECRET = "creem_secret";
const ENV = ["POLAR_WEBHOOK_SECRET", "DODO_PAYMENTS_WEBHOOK_KEY", "CREEM_WEBHOOK_SECRET"] as const;
const saved = ENV.map((name) => process.env[name]);

before(() => {
  process.env.POLAR_WEBHOOK_SECRET = STANDARD_SECRET;
  process.env.DODO_PAYMENTS_WEBHOOK_KEY = STANDARD_SECRET;
  process.env.CREEM_WEBHOOK_SECRET = CREEM_SECRET;
});
after(() => {
  ENV.forEach((name, i) => {
    if (saved[i] === undefined) delete process.env[name];
    else process.env[name] = saved[i];
  });
});

function sign(body: string, signingKey: Buffer, timestamp = Math.floor(Date.now() / 1000)) {
  const signature = createHmac("sha256", signingKey)
    .update(`msg_1.${timestamp}.${body}`)
    .digest("base64");
  return new Headers({
    "webhook-id": "msg_1",
    "webhook-timestamp": String(timestamp),
    // Gateways send several signatures while a secret is being rotated.
    "webhook-signature": `v1,${Buffer.alloc(32).toString("base64")} v1,${signature}`,
  });
}

test("standard webhook known-answer vector", () => {
  // Example from the Standard Webhooks specification.
  const headers = new Headers({
    "webhook-id": "msg_p5jXN8AQM9LWM0D4loKWxJek",
    "webhook-timestamp": "1614265330",
    "webhook-signature": "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=",
  });
  const secret = Buffer.from("MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw", "base64");
  const verify = (now: number) =>
    verifyStandardWebhook('{"test": 2432232314}', headers, [secret], now);
  assert.equal(verify(1614265330_000), "msg_p5jXN8AQM9LWM0D4loKWxJek");
  assert.throws(() => verify(1614265330_000 + 301_000), InvalidSignatureError);
});

test("polar: verifies new and legacy secrets, rejects tampering", () => {
  const polar = new PolarProvider();
  const body = JSON.stringify({
    type: "order.paid",
    data: {
      id: "ord_1",
      billing_reason: "purchase",
      total_amount: 500,
      currency: "usd",
      customer_id: "cus_1",
      subscription_id: null,
      metadata: { userId: "u1", planKey: "credits_500" },
    },
  });
  const event = polar.parseWebhookEvent(body, sign(body, key));
  assert.equal(event.id, "msg_1");
  assert.deepEqual(event.purchase, { paymentId: "ord_1" });
  assert.equal(event.amountCents, 500);
  assert.equal(event.currency, "usd");
  assert.deepEqual(event.metadata, { userId: "u1", planKey: "credits_500" });
  assert.equal(event.subscriptionId, undefined);

  assert.throws(
    () => polar.parseWebhookEvent(body.replace("500", "999"), sign(body, key)),
    InvalidSignatureError
  );
  assert.throws(() => polar.parseWebhookEvent(body, new Headers()), InvalidSignatureError);
  assert.throws(
    () => polar.parseWebhookEvent(body, sign(body, key, Math.floor(Date.now() / 1000) - 600)),
    InvalidSignatureError
  );

  process.env.POLAR_WEBHOOK_SECRET = LEGACY_SECRET;
  assert.equal(polar.parseWebhookEvent(body, sign(body, Buffer.from(LEGACY_SECRET))).id, "msg_1");
  assert.throws(() => polar.parseWebhookEvent(body, sign(body, key)), InvalidSignatureError);
  process.env.POLAR_WEBHOOK_SECRET = STANDARD_SECRET;
});

test("a missing secret is a configuration error, not a pass", () => {
  delete process.env.DODO_PAYMENTS_WEBHOOK_KEY;
  assert.throws(
    () => new DodoProvider().parseWebhookEvent("{}", sign("{}", Buffer.alloc(0))),
    PaymentConfigError
  );
  process.env.DODO_PAYMENTS_WEBHOOK_KEY = STANDARD_SECRET;
});

test("dodo: renewals are paid, trial activation is not", () => {
  const parse = (type: string, data: object) => {
    const body = JSON.stringify({ type, data: { subscription_id: "sub_1", ...data } });
    return new DodoProvider().parseWebhookEvent(body, sign(body, key));
  };
  assert.equal(parse("subscription.renewed", {}).periodPaid, true);
  assert.equal(parse("subscription.active", { trial_period_days: 0 }).periodPaid, true);
  assert.equal(parse("subscription.active", { trial_period_days: 14 }).periodPaid, false);
  assert.equal(parse("subscription.on_hold", {}).periodPaid, false);
  assert.equal(parse("payment.succeeded", { total_amount: 0 }).periodPaid, false);
  const renewal = parse("payment.succeeded", { payment_id: "pay_1", total_amount: 1900 });
  assert.equal(renewal.subscriptionId, "sub_1");
  assert.equal(renewal.periodPaid, true);
  assert.equal(renewal.purchase, undefined);
});

test("creem: verifies the bare hex digest and reads eventType/object", () => {
  const creem = new CreemProvider();
  const body = JSON.stringify({
    id: "evt_1",
    eventType: "subscription.paid",
    object: { id: "sub_1", customer: { id: "cust_1" }, metadata: { userId: "u1" } },
  });
  const signature = createHmac("sha256", CREEM_SECRET).update(body).digest("hex");
  const event = creem.parseWebhookEvent(body, new Headers({ "creem-signature": signature }));
  assert.equal(event.id, "evt_1");
  assert.equal(event.subscriptionId, "sub_1");
  assert.equal(event.customerId, "cust_1");
  assert.equal(event.periodPaid, true);
  for (const bad of ["", "00", `${signature.slice(0, -2)}zz`]) {
    assert.throws(
      () => creem.parseWebhookEvent(body, new Headers({ "creem-signature": bad })),
      InvalidSignatureError
    );
  }
});

test("creem: parses refund.created for subscription and checkout", () => {
  const creem = new CreemProvider();
  const parse = (object: object) => {
    const body = JSON.stringify({ id: "evt_ref", eventType: "refund.created", object });
    const signature = createHmac("sha256", CREEM_SECRET).update(body).digest("hex");
    return creem.parseWebhookEvent(body, new Headers({ "creem-signature": signature }));
  };
  const sub = parse({
    id: "ref_1",
    status: "succeeded",
    refund_amount: 250,
    refund_currency: "usd",
    reason: "requested",
    subscription: { id: "sub_1", metadata: { userId: "u1" } },
    customer: { id: "cus_1" },
    transaction: { id: "txn_1", amount_paid: 1000, currency: "usd" },
  });
  assert.equal(sub.reversal?.kind, "refund");
  assert.equal(sub.subscriptionId, "sub_1");
  assert.equal(sub.customerId, "cus_1");
  assert.equal(sub.amountCents, 250);
  const one = parse({
    id: "ref_2",
    status: "succeeded",
    refund_amount: 100,
    refund_currency: "usd",
    checkout: { id: "chk_1", metadata: { userId: "u2", packKey: "credits_100" } },
    transaction: { id: "txn_2", amount_paid: 100, currency: "usd", customer: { id: "cus_2" } },
  });
  assert.equal(one.reversal?.paymentId, "chk_1");
  assert.deepEqual(one.metadata, { userId: "u2", packKey: "credits_100" });
});

test("creem: parses dispute.created", () => {
  const creem = new CreemProvider();
  const body = JSON.stringify({
    id: "evt_disp",
    eventType: "dispute.created",
    object: {
      id: "disp_1",
      amount: 300,
      currency: "usd",
      transaction: { id: "txn_1", amount_paid: 1000, currency: "usd", customer: { id: "cus_1" } },
      checkout: { id: "chk_1", metadata: { userId: "u1" } },
    },
  });
  const signature = createHmac("sha256", CREEM_SECRET).update(body).digest("hex");
  const event = creem.parseWebhookEvent(body, new Headers({ "creem-signature": signature }));
  assert.equal(event.reversal?.kind, "dispute");
  assert.equal(event.reversal?.reversalId, "disp_1");
  assert.equal(event.customerId, "cus_1");
  assert.equal(event.amountCents, 300);
});

test("creem: parses refund.created when only order/order_id or checkout_id is present", () => {
  const creem = new CreemProvider();
  const parse = (object: object) => {
    const body = JSON.stringify({ id: "evt_ref_order", eventType: "refund.created", object });
    const signature = createHmac("sha256", CREEM_SECRET).update(body).digest("hex");
    return creem.parseWebhookEvent(body, new Headers({ "creem-signature": signature }));
  };
  const byOrder = parse({
    id: "ref_ord_1",
    refund_amount: 500,
    refund_currency: "usd",
    order_id: "ord_123",
    checkout_id: "chk_456",
    transaction: { id: "txn_789", amount_paid: 500, currency: "usd" },
  });
  assert.equal(byOrder.reversal?.checkoutId, "chk_456");
  assert.equal(byOrder.reversal?.orderId, "ord_123");
  assert.equal(byOrder.reversal?.paymentId, "chk_456");

  const orderOnly = parse({
    id: "ref_ord_2",
    refund_amount: 500,
    refund_currency: "usd",
    order: { id: "ord_only_1", amount_paid: 500 },
  });
  assert.equal(orderOnly.reversal?.orderId, "ord_only_1");
  assert.equal(orderOnly.reversal?.paymentId, "ord_only_1");
});

test("creem: checkout.completed falls back to checkout amount/currency and uppercases currency", () => {
  const creem = new CreemProvider();
  const body = JSON.stringify({
    id: "evt_chk_1",
    eventType: "checkout.completed",
    object: {
      id: "chk_amt_1",
      amount: 1900,
      currency: "usd",
      order: { id: "ord_1", status: "paid" },
      customer: { id: "cus_1" },
      metadata: { userId: "u1", planKey: "pro" },
    },
  });
  const signature = createHmac("sha256", CREEM_SECRET).update(body).digest("hex");
  const event = creem.parseWebhookEvent(body, new Headers({ "creem-signature": signature }));
  assert.equal(event.amountCents, 1900);
  assert.equal(event.currency, "USD");
  assert.equal(event.purchase?.paymentId, "chk_amt_1");
});
