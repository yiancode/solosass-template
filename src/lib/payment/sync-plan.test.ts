import assert from "node:assert/strict";
import test from "node:test";
import { monthsIntoPeriod, subscriptionCreditReference } from "./subscription-credits";
import { planSubscriptionSync, type StoredSubscription, willRenew } from "./sync-plan";
import type { ProviderSubscription } from "./types";

const ids = (provider: string, plan: string) => ({
  monthly: `${provider}_${plan}_m`,
  yearly: `${provider}_${plan}_y`,
});
const config = {
  plans: ["pro", "team"].map((key) => ({
    key,
    stripePriceIds: ids("stripe", key),
    creemProductIds: ids("creem", key),
    polarProductIds: ids("polar", key),
    dodoProductIds: ids("dodo", key),
  })),
};
const T = (minute: number) => new Date(Date.UTC(2026, 11, 1, 0, minute));

const remote: ProviderSubscription = {
  id: "sub_1",
  customerId: "cus_1",
  productId: "polar_pro_m",
  status: "active",
  interval: "monthly",
  currentPeriodStart: T(0),
  currentPeriodEnd: new Date(Date.UTC(2027, 0, 1)),
  cancelAtPeriodEnd: false,
  canceledAt: null,
  metadata: {},
};
const stored: StoredSubscription = {
  userId: "owner",
  organizationId: null,
  planId: "pro",
  status: "active",
  interval: "monthly",
  updatedAt: T(5),
};

function plan(overrides: Partial<Parameters<typeof planSubscriptionSync>[0]> = {}) {
  return planSubscriptionSync({
    provider: "polar",
    remote,
    existing: null,
    ownerId: "owner",
    metadata: {},
    fetchedAt: T(10),
    periodPaid: false,
    config,
    ...overrides,
  });
}

test("credits need both proof of payment and an active subscription", () => {
  const grants = (status: ProviderSubscription["status"], periodPaid: boolean) => {
    const result = plan({ remote: { ...remote, status }, periodPaid });
    return result.action === "write" && result.grantCredits;
  };
  assert.equal(grants("active", true), true);
  assert.equal(grants("active", false), false);
  assert.equal(grants("trialing", true), false);
  assert.equal(grants("past_due", true), false);
  assert.equal(grants("canceled", true), false);
});

test("state fetched before the stored state is dropped", () => {
  assert.deepEqual(plan({ existing: stored, fetchedAt: T(4) }), {
    action: "skip",
    reason: "stale",
  });
  assert.equal(plan({ existing: stored, fetchedAt: T(5) }).action, "write");
});

test("metadata cannot move a subscription to another user", () => {
  const result = plan({ existing: stored, ownerId: "attacker" });
  assert.equal(result.action === "write" && result.values.userId, "owner");
});

test("plan follows the product, then stored plan, then valid metadata", () => {
  const planId = (overrides: Parameters<typeof plan>[0]) => {
    const result = plan(overrides);
    return result.action === "write" ? result.values.planId : result.reason;
  };
  const unknown = { ...remote, productId: "other" };
  assert.equal(
    planId({ remote: { ...remote, productId: "polar_team_y" }, existing: stored }),
    "team"
  );
  assert.equal(planId({ remote: unknown, existing: stored }), "pro");
  assert.equal(planId({ remote: unknown, metadata: { planKey: "team" } }), "team");
  assert.equal(planId({ remote: unknown, metadata: { planKey: "nope" } }), "unknown_plan");
  assert.equal(planId({ ownerId: null }), "unknown_user");
});

test("cancellation is reported exactly once and cleared on reactivation", () => {
  const canceled = { ...remote, status: "canceled" as const };
  const first = plan({ remote: canceled, existing: stored });
  assert.equal(first.action === "write" && first.newlyCanceled, true);
  const second = plan({ remote: canceled, existing: { ...stored, status: "canceled" } });
  assert.equal(second.action === "write" && second.newlyCanceled, false);
  const back = plan({ existing: { ...stored, status: "canceled" } });
  assert.equal(back.action === "write" && back.values.canceledAt, null);
});

test("credit references stay stable and are unique per month", () => {
  const start = new Date("2026-01-31T00:00:00.000Z");
  const end = new Date("2027-01-31T00:00:00.000Z");
  const reference = subscriptionCreditReference("stripe", "sub_1", start, end);
  assert.equal(
    reference,
    "subscription:stripe:sub_1:2026-01-31T00:00:00.000Z:2027-01-31T00:00:00.000Z"
  );
  assert.equal(subscriptionCreditReference("stripe", "sub_1", start, end, 3), `${reference}:m3`);

  assert.equal(monthsIntoPeriod(start, new Date("2026-01-31T00:00:00.000Z")), 0);
  assert.equal(monthsIntoPeriod(start, new Date("2026-02-27T23:59:59.000Z")), 0);
  assert.equal(monthsIntoPeriod(start, new Date("2026-02-28T00:00:00.000Z")), 1);
  assert.equal(monthsIntoPeriod(start, new Date("2026-03-30T00:00:00.000Z")), 1);
  assert.equal(monthsIntoPeriod(start, new Date("2027-01-30T00:00:00.000Z")), 11);
});

test("account deletion cancels only subscriptions that would charge again", () => {
  assert.equal(willRenew({ status: "active", cancelAtPeriodEnd: false }), true);
  assert.equal(willRenew({ status: "trialing", cancelAtPeriodEnd: false }), true);
  assert.equal(willRenew({ status: "past_due", cancelAtPeriodEnd: false }), true);
  assert.equal(willRenew({ status: "active", cancelAtPeriodEnd: true }), false);
  assert.equal(willRenew({ status: "canceled", cancelAtPeriodEnd: false }), false);
  assert.equal(willRenew({ status: "incomplete", cancelAtPeriodEnd: false }), false);
});
