import assert from "node:assert/strict";
import test from "node:test";
import { matchDestinations } from "./jump-search";

const links = [
  { label: "套餐与账单", href: "/settings/billing" },
  { label: "API 密钥", href: "/settings/api-keys" },
  { label: "账号设置", href: "/settings" },
];

test("Enter picks the settings page ahead of its children", () => {
  assert.equal(matchDestinations(links, " settings ")[0], links[2]);
  assert.equal(matchDestinations(links, "账号设置")[0], links[2]);
  assert.deepEqual(matchDestinations(links, "set"), links);
});

test("quick jump ignores word separators and casing in paths and translated names", () => {
  for (const query of ["api keys", "API-Keys", "api密钥", "/settings/api-keys"]) {
    assert.deepEqual(matchDestinations(links, query), [links[1]]);
  }
});

test("quick jump preserves menu order and only returns visible destinations", () => {
  assert.deepEqual(matchDestinations(links, " "), links);
  assert.deepEqual(matchDestinations(links, "/admin"), []);
});
