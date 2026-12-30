import assert from "node:assert/strict";
import { test } from "node:test";
import { getCreemApiMode, validateCreemConfig } from "./creem";
import { resolvePaymentAppUrl } from "./http";
import {
  buildReversalReferenceId,
  calculateReversalCredits,
  collectReversalPaymentIds,
} from "./reversal";

test("reversal reference is deterministic across event ids", () => {
  const reversal = {
    kind: "refund" as const,
    reversalId: "ref_1",
    amountCents: 100,
    totalPaidCents: 100,
    currency: "usd",
  };
  assert.equal(buildReversalReferenceId("creem", reversal), "creem:refund:ref_1:credits");
  assert.equal(
    buildReversalReferenceId("creem", reversal),
    buildReversalReferenceId("creem", reversal)
  );
});
test("reversal credits handle full partial dispute and rounding", () => {
  const base = { kind: "refund" as const, reversalId: "r", currency: "usd" };
  assert.equal(
    calculateReversalCredits(100, { ...base, amountCents: 100, totalPaidCents: 100 }),
    100
  );
  assert.equal(
    calculateReversalCredits(100, { ...base, amountCents: 250, totalPaidCents: 1000 }),
    25
  );
  assert.equal(calculateReversalCredits(101, { ...base, amountCents: 1, totalPaidCents: 3 }), 34);
  assert.equal(
    calculateReversalCredits(100, { ...base, kind: "dispute", amountCents: 0, totalPaidCents: 0 }),
    100
  );
  assert.equal(calculateReversalCredits(0, { ...base, amountCents: 1, totalPaidCents: 2 }), 0);
});
test("creem config and app URL validation", () => {
  assert.equal(getCreemApiMode("creem_test_x"), "test");
  assert.equal(getCreemApiMode("creem_live_x"), "live");
  assert.throws(
    () => validateCreemConfig("creem_test_x", { NODE_ENV: "production" } as NodeJS.ProcessEnv),
    /test API key/i
  );
  assert.doesNotThrow(() =>
    validateCreemConfig("creem_test_x", { NODE_ENV: "production", CREEM_ALLOW_TEST_MODE: "true" })
  );
  assert.doesNotThrow(() => validateCreemConfig("creem_live_x", { NODE_ENV: "production" }));
  assert.throws(() => validateCreemConfig("placeholder", {} as NodeJS.ProcessEnv));
  assert.equal(
    resolvePaymentAppUrl({ NODE_ENV: "development" } as NodeJS.ProcessEnv),
    "http://localhost:3000"
  );
  assert.throws(
    () => resolvePaymentAppUrl({ NODE_ENV: "production" } as NodeJS.ProcessEnv),
    /APP_URL/
  );
  assert.equal(
    resolvePaymentAppUrl({ APP_URL: "https://example.com/" } as unknown as NodeJS.ProcessEnv),
    "https://example.com"
  );
});

test("reversal payment IDs deduplicate checkout, order, payment and transaction IDs", () => {
  assert.deepEqual(
    collectReversalPaymentIds({
      kind: "refund",
      reversalId: "ref_1",
      paymentId: "chk_1",
      checkoutId: "chk_1",
      orderId: "ord_1",
      transactionId: "txn_1",
    }),
    ["chk_1", "ord_1", "txn_1"]
  );
  assert.deepEqual(collectReversalPaymentIds({ kind: "refund", reversalId: "ref_2" }), []);
});
