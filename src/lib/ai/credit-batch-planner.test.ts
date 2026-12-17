import assert from "node:assert/strict";
import test from "node:test";
import { planBatchDeductions, planBatchReturns } from "./credit-batch-planner";

test("credit planner uses FIFO batches", () => {
  const plan = planBatchDeductions(
    [
      { id: "b1", remaining: 3 },
      { id: "b2", remaining: 5 },
    ],
    6
  );

  assert.deepEqual(plan, [
    { batchId: "b1", amount: 3 },
    { batchId: "b2", amount: 3 },
  ]);
});

test("credit planner throws on insufficient funds", () => {
  assert.throws(() => {
    planBatchDeductions([{ id: "b1", remaining: 2 }], 3);
  }, /Insufficient credits/);
});

test("returned credits go back to the last batches first", () => {
  const deductions = [
    { batchId: "expires-first", amount: 30 },
    { batchId: "expires-later", amount: 50 },
  ];
  assert.deepEqual(planBatchReturns(deductions, 20), [{ batchId: "expires-later", amount: 20 }]);
  assert.deepEqual(planBatchReturns(deductions, 80), [
    { batchId: "expires-later", amount: 50 },
    { batchId: "expires-first", amount: 30 },
  ]);
  assert.deepEqual(planBatchReturns(deductions, 0), []);
  assert.throws(() => planBatchReturns(deductions, 81));
});
