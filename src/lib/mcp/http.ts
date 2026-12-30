import { type ApiKeyUser, authenticateApiKey } from "@/lib/api-keys";
import { handleMcpMessage, type McpServer } from "./protocol";
import type { McpContext } from "./server";

const MAX_BODY_BYTES = 1024 * 1024;

/** Enforce the wire-byte limit even for chunked requests and multi-byte text. */
async function readBody(request: Request) {
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        void reader.cancel().catch(() => {});
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

/**
 * Browsers always send `Origin`, MCP clients usually do not. Refusing foreign origins protects
 * against DNS rebinding and other sites calling this endpoint from a user's browser.
 */
export function isAllowedOrigin(origin: string | null, appUrl: string): boolean {
  if (origin === null) return true;
  try {
    return new URL(origin).origin === new URL(appUrl).origin;
  } catch {
    return false;
  }
}

/** Streamable HTTP endpoint: origin check, bearer auth, then one JSON-RPC message. */
export async function handleMcpPost(
  request: Request,
  deps: {
    server: McpServer<McpContext>;
    appUrl: string;
    authenticate?: (header: string | null) => Promise<ApiKeyUser | null>;
  }
): Promise<Response> {
  if (!isAllowedOrigin(request.headers.get("origin"), deps.appUrl)) {
    return Response.json({ error: "Origin not allowed" }, { status: 403 });
  }

  const authenticate = deps.authenticate ?? authenticateApiKey;
  const user = await authenticate(request.headers.get("authorization"));
  if (!user) {
    return Response.json(
      { error: "Unauthorized: send an API key as a Bearer token" },
      { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="mcp"' } }
    );
  }

  const body = await readBody(request);
  if (body === null) {
    return Response.json({ error: "Request body too large" }, { status: 413 });
  }

  const reply = await handleMcpMessage(deps.server, body, request.headers, { userId: user.id });
  return reply.body === undefined
    ? new Response(null, { status: reply.status })
    : Response.json(reply.body, { status: reply.status, headers: { "Cache-Control": "no-store" } });
}
