import assert from "node:assert/strict";
import test from "node:test";
import { createWorkersDb } from "./workers";

const CONTEXT = Symbol.for("__cloudflare-context__");
const scope = globalThis as { [CONTEXT]?: unknown };

test("each Workers request gets its own database client", (t) => {
  t.after(() => {
    delete scope[CONTEXT];
  });
  let opened = 0;
  const db = createWorkersDb((url) => {
    const id = ++opened;
    return {
      url,
      describe() {
        return `${id}:${this.url}`;
      },
    };
  });

  scope[CONTEXT] = { env: { HYPERDRIVE: { connectionString: "pg://hyper" } }, ctx: {} };
  assert.equal(db.describe(), "1:pg://hyper");
  assert.equal(db.describe(), "1:pg://hyper");

  scope[CONTEXT] = { env: {}, ctx: {} };
  assert.equal(db.describe(), "2:undefined");
  assert.equal("describe" in db, true);
  assert.equal(opened, 2);
});
