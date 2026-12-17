import assert from "node:assert/strict";
import test from "node:test";
import { calculateCommissionCents, parseReferralCode, readCookie } from "./commission";

test("commission uses the lower of list price and USD amount paid", () => {
  const rate = 0.2;
  const commission = (paidCents?: number | null, currency?: string) =>
    calculateCommissionCents({ listPriceCents: 1900, paidCents, currency, rate });
  assert.equal(commission(1900, "usd"), 380);
  assert.equal(commission(2299, "USD"), 380); // tax included
  assert.equal(commission(950, "usd"), 190); // discounted
  assert.equal(commission(0, "usd"), 0);
  assert.equal(commission(13800, "cny"), 380);
  assert.equal(commission(), 380);
});

test("referral codes are normalized and validated", () => {
  assert.equal(parseReferralCode(" AbCd1234 "), "abcd1234");
  for (const bad of ["", "abc", "a b c d", "x".repeat(17), "../etc", 12345, null]) {
    assert.equal(parseReferralCode(bad), null);
  }
});

test("cookies are read by exact name", () => {
  assert.equal(readCookie("xref=1; ref=abcd; other=2", "ref"), "abcd");
  assert.equal(readCookie("a=b=c", "a"), "b=c");
  assert.equal(readCookie(null, "ref"), null);
});
