import assert from "node:assert/strict";
import test from "node:test";
import { parseBearerKey } from "@/lib/api-keys";
import { handleMcpPost } from "./http";
import { ErrorCode, MODERN_VERSION } from "./protocol";
import { mcpServer } from "./server";

const APP_URL = "https://app.test";
const authenticate = async (header: string | null) =>
  header === "Bearer good" ? { id: "u1", email: "a@example.com", apiKeyId: "k1" } : null;

async function post(body: unknown, headers: Record<string, string> = {}) {
  const response = await handleMcpPost(
    new Request(`${APP_URL}/api/mcp`, {
      method: "POST",
      headers: { authorization: "Bearer good", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    { server: mcpServer, appUrl: APP_URL, authenticate }
  );
  const text = await response.text();
  return {
    status: response.status,
    headers: response.headers,
    json: text ? JSON.parse(text) : null,
  };
}

const legacy = (method: string, params: object = {}, headers?: Record<string, string>) =>
  post(
    { jsonrpc: "2.0", id: 1, method, params },
    { "mcp-protocol-version": "2025-11-25", ...headers }
  );

function modern(method: string, params: Record<string, unknown> = {}, headers = {}) {
  const name = (params.name ?? params.uri) as string | undefined;
  return post(
    {
      jsonrpc: "2.0",
      id: "a",
      method,
      params: {
        ...params,
        _meta: {
          "io.modelcontextprotocol/protocolVersion": MODERN_VERSION,
          "io.modelcontextprotocol/clientInfo": { name: "test", version: "1" },
          "io.modelcontextprotocol/clientCapabilities": {},
        },
      },
    },
    {
      "mcp-protocol-version": MODERN_VERSION,
      "mcp-method": method,
      ...(name && { "mcp-name": name }),
      ...headers,
    }
  );
}

test("auth: requires a valid key and an allowed origin", async () => {
  const body = { jsonrpc: "2.0", id: 1, method: "tools/list" };
  for (const authorization of ["", "Bearer bad", "good"]) {
    const reply = await post(body, { authorization });
    assert.equal(reply.status, 401);
    assert.match(reply.headers.get("www-authenticate") ?? "", /^Bearer/);
  }
  assert.equal((await post(body, { origin: "https://evil.test" })).status, 403);
  assert.equal((await post(body, { origin: "null" })).status, 403);
  assert.equal((await post(body, { origin: APP_URL })).status, 200);
});

test("auth: only well-formed keys reach the database", () => {
  const key = `sk-${"a1".repeat(32)}`;
  assert.equal(parseBearerKey(`Bearer ${key}`), key);
  assert.equal(parseBearerKey(`bearer ${key}`), key);
  for (const bad of [null, "", key, `Basic ${key}`, "Bearer sk-short", `Bearer ${key} x`]) {
    assert.equal(parseBearerKey(bad), null);
  }
});

test("legacy: initialize handshake and version negotiation", async () => {
  const init = (protocolVersion: string) =>
    post({ jsonrpc: "2.0", id: 0, method: "initialize", params: { protocolVersion } });
  const { json, headers } = await init("2025-06-18");
  assert.equal(json.id, 0);
  assert.equal(json.result.protocolVersion, "2025-06-18");
  assert.deepEqual(json.result.capabilities, { tools: {}, resources: {} });
  assert.equal(json.result.serverInfo.name, "solosaas");
  assert.equal(headers.get("mcp-session-id"), null);
  assert.equal((await init("1999-01-01")).json.result.protocolVersion, "2025-11-25");

  const ack = await post({ jsonrpc: "2.0", method: "notifications/initialized" });
  assert.equal(ack.status, 202);
  assert.equal(ack.json, null);
});

test("tools/list exposes definitions without implementation details", async () => {
  const { json } = await legacy("tools/list");
  assert.deepEqual(
    json.result.tools.map((tool: { name: string }) => tool.name),
    ["get_account_credits", "list_ai_models", "generate_completion", "list_organizations"]
  );
  const completion = json.result.tools[2];
  assert.equal(completion.inputSchema.type, "object");
  assert.deepEqual(completion.inputSchema.required, ["prompt"]);
  assert.equal("resultType" in json.result, false);
});

test("tools/call runs tools and reports bad input to the model", async () => {
  const ok = await legacy("tools/call", { name: "list_ai_models" });
  assert.equal(ok.json.result.isError, false);
  assert.ok(ok.json.result.structuredContent.models.length > 0);
  assert.deepEqual(JSON.parse(ok.json.result.content[0].text), ok.json.result.structuredContent);

  const missing = await legacy("tools/call", { name: "generate_completion", arguments: {} });
  assert.equal(missing.json.result.isError, true);
  assert.match(missing.json.result.content[0].text, /Invalid arguments/);

  const model = await legacy("tools/call", {
    name: "generate_completion",
    arguments: { prompt: "hi", model: "gpt-2" },
  });
  assert.match(model.json.result.content[0].text, /Model not available/);

  const unknown = await legacy("tools/call", { name: "rm_rf" });
  assert.equal(unknown.json.error.code, ErrorCode.InvalidParams);
});

test("resources can be listed and read", async () => {
  const list = await legacy("resources/list");
  assert.ok(list.json.result.resources.every((item: object) => !("read" in item)));
  const read = await legacy("resources/read", { uri: "solosaas://plans" });
  assert.ok(JSON.parse(read.json.result.contents[0].text).plans.length > 0);
  const missing = await legacy("resources/read", { uri: "file:///etc/passwd" });
  assert.equal(missing.json.error.code, -32002);
});

test("modern: discover, result type and cache hints", async () => {
  const discover = await modern("server/discover");
  assert.equal(discover.status, 200);
  assert.equal(discover.json.result.resultType, "complete");
  assert.ok(discover.json.result.supportedVersions.includes(MODERN_VERSION));
  assert.equal(discover.json.result._meta["io.modelcontextprotocol/serverInfo"].name, "solosaas");
  const list = await modern("tools/list");
  assert.equal(list.json.result.cacheScope, "public");
  const read = await modern("resources/read", { uri: "solosaas://models" });
  assert.equal(read.json.result.cacheScope, "private");
  assert.equal((await modern("initialize")).status, 404);
});

test("modern: headers must match the body", async () => {
  const call = { name: "list_ai_models" };
  for (const headers of [
    { "mcp-name": "get_account_credits" },
    { "mcp-method": "tools/list" },
    { "mcp-protocol-version": "2025-11-25" },
  ]) {
    const reply = await modern("tools/call", call, headers);
    assert.equal(reply.status, 400);
    assert.equal(reply.json.error.code, ErrorCode.HeaderMismatch);
  }
  const encoded = `=?base64?${Buffer.from("list_ai_models").toString("base64")}?=`;
  assert.equal((await modern("tools/call", call, { "mcp-name": encoded })).status, 200);
});

test("protocol errors use the specified codes", async () => {
  const version = await legacy("tools/list", {}, { "mcp-protocol-version": "2030-01-01" });
  assert.equal(version.status, 400);
  assert.equal(version.json.error.code, ErrorCode.UnsupportedProtocolVersion);
  assert.equal(version.json.error.data.requested, "2030-01-01");

  const parse = await post("{nope");
  assert.equal(parse.status, 400);
  assert.equal(parse.json.error.code, ErrorCode.ParseError);
  assert.equal(parse.json.id, null);

  const batch = await post([{ jsonrpc: "2.0", id: 1, method: "ping" }]);
  assert.equal(batch.json.error.code, ErrorCode.InvalidRequest);

  assert.equal((await legacy("nope")).json.error.code, ErrorCode.MethodNotFound);
  assert.equal((await modern("nope")).status, 404);
});

test("MCP counts the UTF-8 bytes read, including when Content-Length is absent", async () => {
  const oversized = "中".repeat(350_000);
  assert.equal((await post(oversized)).status, 413);
  assert.equal((await post(oversized, { "content-length": "1" })).status, 413);
  const exact = '{"jsonrpc":"2.0","method":"ping","id":1}';
  assert.equal((await post(exact.padEnd(1024 * 1024))).status, 200);
});
