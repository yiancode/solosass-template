import assert from "node:assert/strict";
import test from "node:test";
import { siteConfig } from "../../config/site.config";
import { resolveCreditPackFromMetadata } from "./webhook-guards";

test("webhook guard resolves credit pack by planKey", () => {
  const pack = resolveCreditPackFromMetadata({ planKey: "credits_2000" }, siteConfig);
  assert.ok(pack);
  assert.equal(pack?.key, "credits_2000");
});

test("webhook guard rejects missing or unknown planKey", () => {
  assert.equal(resolveCreditPackFromMetadata(undefined, siteConfig), null);
  assert.equal(resolveCreditPackFromMetadata({} as Record<string, string>, siteConfig), null);
  assert.equal(resolveCreditPackFromMetadata({ planKey: "unknown_pack" }, siteConfig), null);
});
