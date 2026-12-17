import assert from "node:assert/strict";
import test from "node:test";
import { canChangeRole, canRemoveMember, hasRole, organizationSlug } from "./policy";

test("roles are ordered", () => {
  assert.equal(hasRole("owner", "admin"), true);
  assert.equal(hasRole("admin", "admin"), true);
  assert.equal(hasRole("member", "admin"), false);
});

test("only owners can touch or create owners", () => {
  assert.equal(canChangeRole("owner", "owner", "member"), true);
  assert.equal(canChangeRole("admin", "member", "admin"), true);
  assert.equal(canChangeRole("admin", "member", "owner"), false);
  assert.equal(canChangeRole("admin", "owner", "member"), false);
  assert.equal(canChangeRole("member", "member", "admin"), false);
});

test("members may leave but not remove others", () => {
  assert.equal(canRemoveMember("member", "member", true), true);
  assert.equal(canRemoveMember("member", "member", false), false);
  assert.equal(canRemoveMember("admin", "owner", false), false);
});

test("slugs are URL safe for any name", () => {
  assert.equal(organizationSlug("  Acmé & Co. ", "Ab1"), "acme-co-ab1");
  assert.equal(organizationSlug("我的团队", "x"), "workspace-x");
});
