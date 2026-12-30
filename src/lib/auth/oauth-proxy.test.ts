import assert from "node:assert/strict";
import test from "node:test";
import { installOAuthProxyFetch, isOAuthProxyHost, parseProxyUrl } from "./oauth-proxy";

test("isOAuthProxyHost matches only Google and GitHub OAuth hosts", () => {
  assert.equal(isOAuthProxyHost("accounts.google.com"), true);
  assert.equal(isOAuthProxyHost("OAUTH2.GOOGLEAPIS.COM."), true);
  assert.equal(isOAuthProxyHost("github.com"), true);
  assert.equal(isOAuthProxyHost("api.github.com"), true);
  assert.equal(isOAuthProxyHost("api.stripe.com"), false);
  assert.equal(isOAuthProxyHost("example.com"), false);
});

test("parseProxyUrl parses socks5 and http proxy URLs and rejects unsupported schemes", () => {
  const socks = parseProxyUrl("socks5://user:pass@127.0.0.1:10808");
  assert.deepEqual(socks, {
    kind: "socks5",
    host: "127.0.0.1",
    port: 10808,
    username: "user",
    password: "pass",
    tlsToProxy: false,
  });

  const httpProxy = parseProxyUrl("http://127.0.0.1:8080");
  assert.equal(httpProxy.kind, "http");
  assert.equal(httpProxy.port, 8080);
  assert.equal(httpProxy.tlsToProxy, false);

  assert.throws(() => parseProxyUrl("ftp://127.0.0.1:21"), /unsupported proxy scheme/i);
});

test("installOAuthProxyFetch is idempotent and re-wraps if globalThis.fetch is replaced", () => {
  const originalFetch = globalThis.fetch;
  const prevProxy = process.env.OAUTH_PROXY_URL;
  try {
    process.env.OAUTH_PROXY_URL = "http://127.0.0.1:18080";
    installOAuthProxyFetch();
    const firstWrapped = globalThis.fetch;
    assert.notEqual(firstWrapped, originalFetch);

    // Idempotent when fetch hasn't changed
    installOAuthProxyFetch();
    assert.equal(globalThis.fetch, firstWrapped);

    // Re-wraps if framework replaces globalThis.fetch after module init
    const replacementFetch = ((...args: Parameters<typeof fetch>) =>
      originalFetch(...args)) as typeof fetch;
    globalThis.fetch = replacementFetch;
    installOAuthProxyFetch();
    assert.notEqual(globalThis.fetch, replacementFetch);
  } finally {
    globalThis.fetch = originalFetch;
    if (prevProxy === undefined) delete process.env.OAUTH_PROXY_URL;
    else process.env.OAUTH_PROXY_URL = prevProxy;
  }
});
