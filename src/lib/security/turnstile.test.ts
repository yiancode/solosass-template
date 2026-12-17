import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { verifyTurnstileToken } from "./turnstile";

afterEach(() => {
  delete process.env.TURNSTILE_SECRET_KEY;
});

test("turnstile is bypassed when no secret is configured", async () => {
  assert.deepEqual(await verifyTurnstileToken(null), {
    success: true,
    skipped: true,
    errorCodes: [],
  });
});

test("turnstile rejects missing tokens without calling Cloudflare", async (t) => {
  process.env.TURNSTILE_SECRET_KEY = "secret";
  const fetchMock = t.mock.method(globalThis, "fetch", async () => Response.json({}));
  assert.equal((await verifyTurnstileToken("")).success, false);
  assert.equal(fetchMock.mock.callCount(), 0);
});

test("turnstile returns Cloudflare's verdict and fails closed on network errors", async (t) => {
  process.env.TURNSTILE_SECRET_KEY = "secret";
  t.mock.method(console, "error", () => {});
  const fetchMock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ success: true })
  );
  assert.equal((await verifyTurnstileToken("token", "203.0.113.7")).success, true);
  assert.deepEqual(JSON.parse(String(fetchMock.mock.calls[0].arguments[1]?.body)), {
    secret: "secret",
    response: "token",
    remoteip: "203.0.113.7",
  });

  fetchMock.mock.mockImplementation(async () =>
    Response.json({ success: false, "error-codes": ["timeout-or-duplicate"] })
  );
  assert.deepEqual((await verifyTurnstileToken("token")).errorCodes, ["timeout-or-duplicate"]);

  fetchMock.mock.mockImplementation(async () => {
    throw new Error("offline");
  });
  assert.equal((await verifyTurnstileToken("token")).success, false);
});
