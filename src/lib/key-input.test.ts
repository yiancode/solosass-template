import assert from "node:assert/strict";
import test from "node:test";
import { parseKeyInput } from "./key-input";

test("an invalid or expired request cannot silently create a permanent API key", () => {
  for (const value of [
    null,
    [],
    { name: " " },
    { name: "x".repeat(65) },
    { expiry: "typo" },
    { expiresAt: 0 },
    { expiresAt: "bad" },
    { expiresAt: "1970-01-01T00:00:00Z" },
  ]) {
    assert.equal(parseKeyInput(value, 0), null);
  }
  assert.deepEqual(parseKeyInput({}), { name: "My API Key", expiresAt: null });
  assert.deepEqual(parseKeyInput({ name: " key ", expiresAt: "2026-12-31T08:00:00+08:00" }, 0), {
    name: "key",
    expiresAt: new Date("2026-12-31T00:00:00Z"),
  });
});
