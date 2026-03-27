import assert from "node:assert/strict";
import test from "node:test";
import { siteConfig } from "../../config/site.config";
import {
  parseBillingInterval,
  parseProvider,
  resolveCreditPack,
  resolveSubscriptionPriceId,
} from "./checkout-guards";

const testConfig = {
  ...siteConfig,
  plans: siteConfig.plans.map((plan) =>
    plan.key === "pro"
      ? {
          ...plan,
          stripePriceIds: {
            monthly: "price_pro_monthly_test",
            yearly: "price_pro_yearly_test",
          },
          creemProductIds: {
            monthly: "creem_pro_monthly_test",
            yearly: "creem_pro_yearly_test",
          },
        }
      : plan
  ),
  creditPacks: siteConfig.creditPacks.map((pack, index) => ({
    ...pack,
    stripePriceId: `price_credit_${index + 1}_test`,
  })),
};

test("checkout guards parse provider and interval", () => {
  assert.equal(parseProvider("stripe"), "stripe");
  assert.equal(parseProvider("creem"), "creem");
  assert.equal(parseProvider("hack"), null);

  assert.equal(parseBillingInterval("monthly"), "monthly");
  assert.equal(parseBillingInterval("yearly"), "yearly");
  assert.equal(parseBillingInterval("weekly"), null);
});

test("subscription price id must come from server config", () => {
  const priceId = resolveSubscriptionPriceId({
    config: testConfig,
    planKey: "pro",
    provider: "stripe",
    interval: "monthly",
  });
  assert.equal(priceId, "price_pro_monthly_test");
});

test("credit pack checkout is stripe-only and requires mapped pack", () => {
  const pack = resolveCreditPack({
    config: testConfig,
    planKey: "credits_500",
    provider: "stripe",
  });
  assert.ok(pack);
  assert.equal(pack?.key, "credits_500");

  const nonStripe = resolveCreditPack({
    config: testConfig,
    planKey: "credits_500",
    provider: "creem",
  });
  assert.equal(nonStripe, null);
});
