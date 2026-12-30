import assert from "node:assert/strict";
import test from "node:test";
import { imageKey, matchesImageType } from "./images";

test("object names use trusted extensions and stay below the selected user prefix", () => {
  assert.match(
    imageKey("uploads/chat", "usr_42", "image/jpeg") ?? "",
    /^uploads\/chat\/usr_42\/[\w-]+\.jpg$/
  );
  for (const prefix of [
    "..",
    "uploads//chat",
    "uploads/../other",
    "uploads%2fuser",
    "?key",
    "/",
    "a\\b",
    {},
    null,
  ]) {
    assert.equal(imageKey(prefix, "usr_42", "image/png"), null);
  }
  assert.equal(imageKey("uploads", "..", "image/webp"), null);
  assert.equal(imageKey("uploads", "usr", "image/svg+xml"), null);
});

test("image signatures must match the declared type", () => {
  for (const [type, header] of [
    ["png", "89504e470d0a1a0a"],
    ["jpeg", "ffd8ff"],
    ["gif", "474946383961"],
    ["webp", "524946460000000057454250"],
  ]) {
    const bytes = Buffer.from(header.padEnd(32, "0"), "hex");
    assert.ok(matchesImageType(bytes, `image/${type}`));
    assert.equal(matchesImageType(bytes, type === "gif" ? "image/png" : "image/gif"), false);
  }
  assert.equal(matchesImageType(Buffer.alloc(0), "image/jpeg"), false);
});
