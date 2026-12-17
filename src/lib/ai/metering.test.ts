import assert from "node:assert/strict";
import test from "node:test";
import { siteConfig } from "@/config/site.config";
import { calculateTokenCredits, estimatePromptTokens, estimateTokens } from "./metering";
import { availableModels, getEnabledModels, isModelEnabled } from "./models";

const config = { creditValueUsd: 0.01, markup: 1, minCreditsPerRequest: 1 };

test("credits follow the model's input and output prices", () => {
  // Opus: 10k in = $0.04, 5k out = $0.10
  assert.equal(calculateTokenCredits("claude-opus-5-5", 10_000, 5_000, config), 14);
  assert.equal(calculateTokenCredits("claude-opus-5-5", 5_000, 10_000, config), 22);
  assert.equal(
    calculateTokenCredits("claude-opus-5-5", 10_000, 5_000, { ...config, markup: 2 }),
    28
  );
});

test("a minimum applies and partial credits round up", () => {
  assert.equal(calculateTokenCredits("gpt-6-luna", 10, 10, config), 1);
  assert.equal(
    calculateTokenCredits("gpt-6-luna", 0, 0, { ...config, minCreditsPerRequest: 3 }),
    3
  );
  assert.equal(calculateTokenCredits("claude-opus-5-5", 0, 501, config), 2);
});

test("missing usage never produces NaN credits", () => {
  assert.equal(calculateTokenCredits("gpt-6-luna", Number.NaN, Number.NaN, config), 1);
  assert.throws(() => calculateTokenCredits("nope", 1, 1, config), /Unknown model/);
});

test("flat prices in the site config still win", (t) => {
  const prices = siteConfig.ai.creditsPerMessage;
  prices["gpt-6-luna"] = 7;
  t.after(() => delete prices["gpt-6-luna"]);
  assert.equal(calculateTokenCredits("gpt-6-luna", 1_000_000, 1_000_000, config), 7);
});

test("token estimates err high for Latin and CJK text", () => {
  assert.ok(estimateTokens("The quick brown fox jumps over the lazy dog.") >= 10);
  assert.ok(estimateTokens("敏捷的棕色狐狸跳过了懒狗") >= 12);
  assert.ok(estimatePromptTokens("hi", [{ content: "" }, { content: "" }]) >= 16);
});

test("site config only references registered models", () => {
  const ids = availableModels.map((model) => model.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(getEnabledModels().length, siteConfig.ai.enabledModels.length);
  assert.ok(isModelEnabled(siteConfig.ai.defaultModel));
});
