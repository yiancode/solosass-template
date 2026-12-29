import assert from "node:assert/strict";
import test from "node:test";
import { getPostSignUpDestination } from "./post-sign-up";
import { getEnabledOAuthProviders, isEmailVerificationEnabled } from "./providers";

test("no credentials disables OAuth and email verification", () => {
  assert.deepEqual(getEnabledOAuthProviders({}), []);
  assert.equal(isEmailVerificationEnabled({}), false);
});

test("incomplete providers are excluded independently", () => {
  assert.deepEqual(
    getEnabledOAuthProviders({
      GITHUB_CLIENT_ID: "id",
      GOOGLE_CLIENT_SECRET: "secret",
      LINUXDO_CLIENT_ID: "id",
      LINUXDO_CLIENT_SECRET: "secret",
    }),
    ["linuxdo"]
  );
  assert.equal(isEmailVerificationEnabled({ RESEND_API_KEY: "" }), false);
});

test("all configured providers and email verification are enabled", () => {
  const env = {
    GITHUB_CLIENT_ID: "id",
    GITHUB_CLIENT_SECRET: "secret",
    GOOGLE_CLIENT_ID: "id",
    GOOGLE_CLIENT_SECRET: "secret",
    LINUXDO_CLIENT_ID: "id",
    LINUXDO_CLIENT_SECRET: "secret",
    RESEND_API_KEY: "test",
  };
  assert.deepEqual(getEnabledOAuthProviders(env), ["github", "google", "linuxdo"]);
  assert.equal(isEmailVerificationEnabled(env), true);
});

test("only verified-by-default signups go straight to the dashboard", () => {
  assert.equal(getPostSignUpDestination(false), "/dashboard");
  assert.equal(getPostSignUpDestination(true), null);
});
