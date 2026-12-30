import assert from "node:assert/strict";
import test from "node:test";
import { checkRelease } from "./check-release.mjs";

const ready = () => Response.json({ data: { status: "ok", schema: "ok" } });
const page = (body = "<html><body>Home</body></html>") =>
  new Response(body, { headers: { "content-type": "text/html; charset=utf-8" } });
const probe = (health, home) =>
  checkRelease("http://test.invalid", {
    request: async (url, options) => {
      assert.equal(options.redirect, "manual");
      return url.pathname === "/" ? home : health;
    },
  });
test("release requires a strict 200 and a rendered homepage", async () => {
  await probe(ready(), page());
  for (const status of [207, 302, 307, 503]) {
    await assert.rejects(
      probe(Response.json({ data: { status: "ok", schema: "ok" } }, { status }), page())
    );
    await assert.rejects(probe(ready(), new Response(null, { status })));
  }
  await assert.rejects(probe(Response.json({ data: { status: "ok" } }), page()));
  await assert.rejects(probe(ready(), page('<html id="__next_error__"><body></body></html>')));
  await assert.rejects(probe(ready(), new Response("ok")));
});
