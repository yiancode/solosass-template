import assert from "node:assert/strict";
import test from "node:test";
import { siteConfig } from "../../config/site.config";
import { resolveProPassPriceId } from "./checkout-guards";
import { checkoutMetadata } from "./http";
import {
  isProPassId,
  planProPassPeriod,
  proPassCreditExpiryDays,
  proPassCredits,
  proPassProviderId,
  resolveProPassFromMetadata,
} from "./pro-pass";

const day = 24 * 60 * 60 * 1000;

test("pro pass: metadata marks a pass and picks its span and credits", () => {
  const monthly = resolveProPassFromMetadata(
    { userId: "u1", planKey: "pro", interval: "monthly", purchaseKind: "pro_pass" },
    siteConfig
  );
  assert.equal(monthly?.interval, "monthly");
  assert.equal(monthly?.days, 30);
  assert.equal(monthly?.credits, 2000);

  const yearly = resolveProPassFromMetadata(
    { userId: "u1", planKey: "pro", interval: "yearly", purchaseKind: "pro_pass" },
    siteConfig
  );
  assert.equal(yearly?.days, 365);
  assert.equal(yearly?.credits, 24000);
});

test("pro pass: credit packs and subscriptions are not mistaken for passes", () => {
  assert.equal(resolveProPassFromMetadata({ planKey: "credits_500" }, siteConfig), null);
  assert.equal(
    resolveProPassFromMetadata({ planKey: "pro", interval: "monthly" }, siteConfig),
    null
  );
  assert.equal(
    resolveProPassFromMetadata(
      { planKey: "free", interval: "monthly", purchaseKind: "pro_pass" },
      siteConfig
    ),
    null
  );
  assert.equal(
    resolveProPassFromMetadata({ planKey: "pro", purchaseKind: "pro_pass" }, siteConfig),
    null
  );
});

test("pro pass: checkout metadata carries the pass marker and interval", () => {
  assert.deepEqual(
    checkoutMetadata({
      userId: "u1",
      planKey: "pro",
      interval: "yearly",
      purchaseKind: "pro_pass",
    }),
    { userId: "u1", planKey: "pro", interval: "yearly", purchaseKind: "pro_pass" }
  );
  assert.deepEqual(checkoutMetadata({ userId: "u1", planKey: "credits_500" }), {
    userId: "u1",
    planKey: "credits_500",
  });
});

test("pro pass: only Creem sells passes, using the one-time product IDs", () => {
  const config = {
    plans: [
      {
        key: "pro",
        stripePriceIds: { monthly: null, yearly: null },
        creemProductIds: { monthly: "prod_monthly", yearly: "prod_yearly" },
        polarProductIds: { monthly: null, yearly: null },
        dodoProductIds: { monthly: null, yearly: null },
        creemProPassProductIds: { monthly: "prod_pass_month", yearly: "prod_pass_year" },
      },
    ],
  };
  assert.equal(
    resolveProPassPriceId({ config, planKey: "pro", provider: "creem", interval: "monthly" }),
    "prod_pass_month"
  );
  assert.equal(
    resolveProPassPriceId({ config, planKey: "pro", provider: "creem", interval: "yearly" }),
    "prod_pass_year"
  );
  assert.equal(
    resolveProPassPriceId({ config, planKey: "pro", provider: "stripe", interval: "monthly" }),
    null
  );
  assert.equal(
    resolveProPassPriceId({ config, planKey: "free", provider: "creem", interval: "monthly" }),
    null
  );
});

test("pro pass: a new pass starts now, or after the latest active period end", () => {
  const now = new Date("2026-12-26T00:00:00Z");
  const fresh = planProPassPeriod([], "monthly", now);
  assert.equal(fresh.start.getTime(), now.getTime());
  assert.equal(fresh.end.getTime(), now.getTime() + 30 * day);

  const future = new Date(now.getTime() + 10 * day);
  const extended = planProPassPeriod(
    [
      { status: "active", currentPeriodEnd: future },
      { status: "canceled", currentPeriodEnd: new Date(now.getTime() + 90 * day) },
      { status: "active", currentPeriodEnd: new Date(now.getTime() - 2 * day) },
    ],
    "yearly",
    now
  );
  assert.equal(extended.start.getTime(), future.getTime());
  assert.equal(extended.end.getTime(), future.getTime() + 365 * day);
});

test("pro pass: ids are recognizable and credits follow the plan", () => {
  const id = proPassProviderId("creem", "ch_123");
  assert.equal(id, "onetime-pass:creem:ch_123");
  assert.equal(isProPassId(id), true);
  assert.equal(isProPassId("sub_123"), false);
  assert.equal(proPassCredits("monthly", 2000), 2000);
  assert.equal(proPassCredits("yearly", 2000), 24000);
  assert.ok(proPassCreditExpiryDays("monthly") >= 30);
  assert.ok(proPassCreditExpiryDays("yearly") >= 365);
});
