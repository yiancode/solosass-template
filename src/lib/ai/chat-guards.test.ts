import assert from "node:assert/strict";
import test from "node:test";
import { isChatOwnedByUser, oncePerStream, usableCompletion } from "./chat-guards";

test("chat guard allows owner only", () => {
  assert.equal(isChatOwnedByUser({ userId: "u1" }, "u1"), true);
  assert.equal(isChatOwnedByUser({ userId: "u2" }, "u1"), false);
  assert.equal(isChatOwnedByUser(null, "u1"), false);
});

test("completion must have visible text and a successful finish", () => {
  assert.ok(usableCompletion("ok", "stop"));
  assert.ok(usableCompletion("partial", "length"));
  for (const reason of ["error", "unknown", "content-filter", "tool-calls"])
    assert.ok(!usableCompletion("text", reason));
  assert.ok(!usableCompletion("   ", "stop"));
});

test("late stream callbacks cannot bill a failed stream or refund a success", async () => {
  for (const first of ["success", "error"]) {
    const finish = oncePerStream();
    const calls: string[] = [];
    const a = finish(async () => {
      await Promise.resolve();
      calls.push(first);
    });
    const b = finish(async () => {
      calls.push("late");
    });
    assert.equal(a, b);
    await Promise.all([a, b]);
    await finish(async () => {
      calls.push("closed");
    });
    assert.deepEqual(calls, [first]);
  }
});
