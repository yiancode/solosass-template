import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { CreemProvider } from "./creem";
import { DodoProvider } from "./dodo";
import { PolarProvider } from "./polar";

const ENV = {
  POLAR_ACCESS_TOKEN: "polar_token",
  DODO_PAYMENTS_API_KEY: "dodo_key",
  CREEM_API_KEY: "creem_test_key",
};
const saved = { ...process.env };
before(() => Object.assign(process.env, ENV));
after(() => {
  for (const name of Object.keys(ENV)) {
    if (saved[name] === undefined) delete process.env[name];
    else process.env[name] = saved[name];
  }
});

const checkout = {
  userId: "u1",
  email: "a@example.com",
  priceId: "prod_1",
  planKey: "pro",
  interval: "monthly",
  successUrl: "https://app.test/ok",
  cancelUrl: "https://app.test/no",
  organizationId: "org_1",
} as const;
const metadata = { userId: "u1", planKey: "pro", interval: "monthly", organizationId: "org_1" };

test("checkout requests match each gateway's API", async (t) => {
  const calls: { url: string; headers: Headers; body: Record<string, unknown> }[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    calls.push({ url, headers: new Headers(init.headers), body: JSON.parse(String(init.body)) });
    return Response.json({ url: "https://pay", checkout_url: "https://pay" });
  });

  for (const provider of [new PolarProvider(), new DodoProvider(), new CreemProvider()]) {
    assert.deepEqual(await provider.createSubscriptionCheckout(checkout), { url: "https://pay" });
  }
  const [polar, dodo, creem] = calls;

  assert.equal(polar.url, "https://api.polar.sh/v1/checkouts/");
  assert.equal(polar.headers.get("authorization"), "Bearer polar_token");
  assert.deepEqual(polar.body.products, ["prod_1"]);
  assert.deepEqual(polar.body.metadata, metadata);

  assert.equal(dodo.url, "https://live.dodopayments.com/checkouts");
  assert.deepEqual(dodo.body.product_cart, [{ product_id: "prod_1", quantity: 1 }]);
  assert.deepEqual(dodo.body.metadata, metadata);

  assert.equal(creem.url, "https://test-api.creem.io/v1/checkouts");
  assert.equal(creem.headers.get("x-api-key"), "creem_test_key");
  assert.deepEqual(creem.body.customer, { email: "a@example.com" });
});

test("subscriptions are normalized to one shape", async (t) => {
  const start = "2026-12-01T00:00:00.000Z";
  const end = "2027-01-01T00:00:00.000Z";
  const responses = [
    {
      id: "s1",
      status: "unpaid",
      recurring_interval: "month",
      current_period_start: start,
      current_period_end: end,
      customer_id: "c1",
      product_id: "p1",
      metadata: { userId: "u1" },
    },
    {
      subscription_id: "s1",
      status: "on_hold",
      payment_frequency_interval: "Month",
      previous_billing_date: start,
      next_billing_date: end,
      customer: { customer_id: "c1" },
      product_id: "p1",
      metadata: { userId: "u1" },
    },
    {
      id: "s1",
      status: "unpaid",
      product: { id: "p1", billing_period: "every-month" },
      customer: "c1",
      current_period_start_date: start,
      current_period_end_date: end,
      metadata: { userId: "u1" },
    },
  ];
  t.mock.method(globalThis, "fetch", async () => Response.json(responses.shift()));

  for (const provider of [new PolarProvider(), new DodoProvider(), new CreemProvider()]) {
    assert.deepEqual(await provider.getSubscription("s1"), {
      id: "s1",
      customerId: "c1",
      productId: "p1",
      status: "past_due",
      interval: "monthly",
      currentPeriodStart: new Date(start),
      currentPeriodEnd: new Date(end),
      cancelAtPeriodEnd: false,
      canceledAt: null,
      metadata: { userId: "u1" },
    });
  }
});

test("gateway errors surface the status", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response("nope", { status: 422 }));
  await assert.rejects(new PolarProvider().getSubscription("s1"), /failed with 422: nope/);
});
