import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import { subscription } from "@/db/schema/subscriptions";
import { webhookEvent, webhookLog } from "@/db/schema/webhooks";
import { getBalance } from "@/lib/ai/credits";
import { PostgresRateLimitStore, reserveRateLimit } from "@/lib/rate-limit";
import {
  markWebhookEventFailed,
  markWebhookEventProcessed,
  startWebhookEvent,
} from "./webhook-events";
import { handlePaymentWebhook } from "./webhook-handler";

const shouldRun = process.env.RUN_DB_INTEGRATION_TESTS === "1" && !!process.env.DATABASE_URL;
const SECRET = "whsec_c2VjcmV0LXNlY3JldC1zZWNyZXQ=";

function delivery(id: string, type: string, data: object) {
  const body = JSON.stringify({ type, data });
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", Buffer.from(SECRET.slice(6), "base64"))
    .update(`${id}.${timestamp}.${body}`)
    .digest("base64");
  return new Request("https://app.test/api/webhooks/polar", {
    method: "POST",
    body,
    headers: {
      "webhook-id": id,
      "webhook-timestamp": String(timestamp),
      "webhook-signature": `v1,${signature}`,
    },
  });
}

test("webhooks converge on the gateway's state", { skip: !shouldRun }, async (t) => {
  delete process.env.RESEND_API_KEY;
  process.env.POLAR_WEBHOOK_SECRET = SECRET;
  process.env.POLAR_ACCESS_TOKEN = "test";

  const userId = `itest_${nanoid()}`;
  const subId = `sub_${nanoid()}`;
  await db.insert(user).values({ id: userId, name: "Test", email: `${userId}@example.test` });
  t.after(() => db.delete(user).where(eq(user.id, userId)));

  const metadata = { userId, planKey: "pro", interval: "monthly" };
  const remote = {
    id: subId,
    status: "active",
    recurring_interval: "month",
    current_period_start: "2026-12-01T00:00:00Z",
    current_period_end: "2027-01-01T00:00:00Z",
    customer_id: `cus_${subId}`,
    product_id: "prod_x",
    metadata,
  };
  t.mock.method(globalThis, "fetch", async () => Response.json(remote));

  const paid = {
    id: "ord",
    billing_reason: "subscription_create",
    subscription_id: subId,
    metadata,
  };
  const send = async (type: string, data: object, id = nanoid()) =>
    (await handlePaymentWebhook("polar", delivery(id, type, data))).json();
  const row = async () =>
    (await db.select().from(subscription).where(eq(subscription.providerId, subId)))[0];

  // Payment arrives first, concurrently with and followed by redundant events.
  const eventId = nanoid();
  await Promise.all([
    send("order.paid", paid, eventId),
    send("subscription.active", { id: subId, metadata }),
    send("subscription.updated", { id: subId, metadata }),
  ]);
  await send("order.paid", paid); // same period, different event
  assert.deepEqual(await send("order.paid", paid, eventId), { received: true, duplicate: true });
  const [log] = await db.select().from(webhookLog).where(eq(webhookLog.eventId, eventId));
  assert.ok(log);
  assert.ok(!log.payload?.includes(userId));
  assert.equal((await row()).status, "active");
  assert.equal(await getBalance(userId), 2000);

  // The subscription ends; a late "active" event must not bring it back.
  remote.status = "canceled";
  await send("subscription.canceled", { id: subId, metadata });
  await send("subscription.active", { id: subId, metadata });
  assert.equal((await row()).status, "canceled");
  assert.equal(await getBalance(userId), 2000);

  const [owner] = await db.select().from(user).where(eq(user.id, userId));
  assert.equal(owner.polarCustomerId, remote.customer_id);

  const bad = delivery(nanoid(), "order.paid", paid);
  bad.headers.set("webhook-signature", "v1,AAAA");
  assert.equal((await handlePaymentWebhook("polar", bad)).status, 400);
});

test("postgres rate limit store counts atomically", { skip: !shouldRun }, async () => {
  const stores = [new PostgresRateLimitStore()];
  const key = `itest:${nanoid()}`;
  const config = { maxRequests: 5, windowSeconds: 60 };
  const now = Math.floor(Date.now() / 60_000) * 60_000;
  const results = await Promise.all(
    Array.from({ length: 12 }, () => reserveRateLimit(key, config, { stores, now }))
  );
  assert.equal(results.filter((r) => r.success).length, 5);
});

test(
  "only one webhook retry wins and a stale attempt cannot change its result",
  { skip: !shouldRun },
  async (t) => {
    const event = nanoid();
    const claim = () => startWebhookEvent("polar", event, "order.paid");
    const first = await claim();
    t.after(() => db.delete(webhookEvent).where(eq(webhookEvent.id, first.id)));
    assert.ok(first.state === "started");
    await markWebhookEventFailed(first);
    const retries = await Promise.all(Array.from({ length: 8 }, claim));
    assert.equal(retries.filter((r) => r.state === "started").length, 1);
    const retry = retries.find((r) => r.state === "started");
    assert.ok(retry?.state === "started");
    assert.equal(await markWebhookEventProcessed(first), false);
    await db
      .update(webhookEvent)
      .set({ updatedAt: new Date(Date.now() - 16 * 60_000) })
      .where(eq(webhookEvent.id, first.id));
    const takeover = await claim();
    assert.ok(takeover.state === "started");
    await markWebhookEventFailed(retry);
    assert.equal(await markWebhookEventProcessed(takeover), true);
    await markWebhookEventFailed(first);
    assert.equal((await claim()).state, "done");
  }
);
