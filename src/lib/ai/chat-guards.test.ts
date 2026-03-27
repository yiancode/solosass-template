import assert from "node:assert/strict";
import test from "node:test";
import { isChatOwnedByUser } from "./chat-guards";

test("chat guard allows owner only", () => {
  assert.equal(isChatOwnedByUser({ userId: "u1" }, "u1"), true);
  assert.equal(isChatOwnedByUser({ userId: "u2" }, "u1"), false);
  assert.equal(isChatOwnedByUser(null, "u1"), false);
});
