import assert from "node:assert/strict";
import test from "node:test";
import { GET } from "@/app/api/health/route";

const skip = process.env.RUN_DB_INTEGRATION_TESTS !== "1" || !process.env.DATABASE_URL;
test("health compatibility and strict schema probe", { skip }, async () => {
  for (const strict of [false, true]) {
    const response = await GET(
      new Request(`http://local.test/api/health${strict ? "?strict=1" : ""}`)
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.deepEqual(await response.json(), {
      data: strict ? { status: "ok", schema: "ok" } : { status: "ok" },
    });
  }
});
