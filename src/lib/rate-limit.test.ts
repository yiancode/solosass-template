import assert from "node:assert/strict";
import test from "node:test";
import {
  evaluateWindow,
  MemoryRateLimitStore,
  type RateLimitStore,
  reserveRateLimit,
} from "./rate-limit";

const config = { maxRequests: 2, windowSeconds: 60 };
const WINDOW_START = 60_000 * 1000;

test("rate limiter blocks once the window is full and reports a retry delay", async () => {
  const options = { stores: [new MemoryRateLimitStore()], now: WINDOW_START + 10_000 };
  assert.equal((await reserveRateLimit("a", config, options)).remaining, 1);
  assert.equal((await reserveRateLimit("a", config, options)).remaining, 0);

  const blocked = await reserveRateLimit("a", config, options);
  assert.equal(blocked.success, false);
  assert.equal(blocked.reset, 50);
  assert.equal((await reserveRateLimit("b", config, options)).success, true);
});

test("released and rejected requests do not consume a slot", async () => {
  const options = { stores: [new MemoryRateLimitStore()], now: WINDOW_START };
  const first = await reserveRateLimit("a", config, options);
  await reserveRateLimit("a", config, options);
  await reserveRateLimit("a", config, options); // rejected
  first.release();
  first.release(); // idempotent
  assert.equal((await reserveRateLimit("a", config, options)).success, true);
  assert.equal((await reserveRateLimit("a", config, options)).success, false);
});

test("previous window is weighted by its remaining overlap", () => {
  const limits = { maxRequests: 10, windowSeconds: 60 };
  const counts = { current: 1, previous: 10 };
  // Start of window: all 10 previous hits still overlap.
  assert.equal(evaluateWindow(counts, limits, WINDOW_START, WINDOW_START).success, false);
  // Half way through: 10 * 0.5 + 1 = 6.
  const half = evaluateWindow(counts, limits, WINDOW_START, WINDOW_START + 30_000);
  assert.equal(half.success, true);
  assert.equal(half.remaining, 4);
});

test("falls through to the next store, then fails open", async (t) => {
  t.mock.method(console, "error", () => {});
  const broken: RateLimitStore = {
    increment: async () => {
      throw new Error("down");
    },
    decrement: async () => {},
  };
  const memory = new MemoryRateLimitStore();
  const options = { stores: [broken, memory], now: WINDOW_START };
  await reserveRateLimit("a", config, options);
  await reserveRateLimit("a", config, options);
  assert.equal((await reserveRateLimit("a", config, options)).success, false);
  assert.equal((await reserveRateLimit("a", config, { stores: [broken] })).success, true);
});
