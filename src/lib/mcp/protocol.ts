/**
 * Model Context Protocol over Streamable HTTP, server side.
 *
 * Speaks both generations of the protocol from one endpoint:
 * - 2026-07-28 ("modern"): stateless, the version travels with every request, `server/discover`.
 * - 2025-11-25 and earlier ("legacy"): `initialize` handshake. We issue no session ID, which
 *   those versions allow, so these requests are stateless as well.
 *
 * Every response is a single JSON object; nothing here needs server-sent events.
 * Spec: https://modelcontextprotocol.io/specification/2026-07-28
 */

export const MODERN_VERSION = "2026-07-28";
export const LEGACY_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"] as const;
export const SUPPORTED_VERSIONS: readonly string[] = [MODERN_VERSION, ...LEGACY_VERSIONS];

const META_VERSION = "io.modelcontextprotocol/protocolVersion";
const META_SERVER_INFO = "io.modelcontextprotocol/serverInfo";

export const ErrorCode = {
  ParseError: -32700,
  InvalidRequest: -32600,
  MethodNotFound: -32601,
  InvalidParams: -32602,
  InternalError: -32603,
  HeaderMismatch: -32020,
  UnsupportedProtocolVersion: -32022,
} as const;

/** A failure reported as a JSON-RPC error. */
export class McpError extends Error {
  constructor(
    readonly code: number,
    message: string,
    readonly data?: unknown
  ) {
    super(message);
    this.name = "McpError";
  }
}

/** A tool failure the model can read and react to, e.g. "insufficient credits". */
export class ToolError extends Error {}

export interface McpTool<Context> {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: Record<string, boolean>;
  /** Validates its own arguments. Returns JSON, which is sent as text and as structured content. */
  call(args: unknown, context: Context): Promise<Record<string, unknown>>;
}

export interface McpResource<Context> {
  uri: string;
  name: string;
  title: string;
  description: string;
  mimeType: string;
  read(context: Context): Promise<string>;
}

export interface McpServer<Context> {
  info: { name: string; title: string; version: string };
  instructions: string;
  tools: McpTool<Context>[];
  resources: McpResource<Context>[];
}

export interface McpReply {
  status: number;
  body?: unknown;
}

interface JsonRpcRequest {
  id?: string | number;
  method: string;
  params: Record<string, unknown>;
}

const LIST_TTL_MS = 5 * 60 * 1000;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function errorBody(id: string | number | null, code: number, message: string, data?: unknown) {
  return { jsonrpc: "2.0", id, error: { code, message, ...(data !== undefined && { data }) } };
}

function parseRequest(message: unknown): JsonRpcRequest {
  if (
    !isObject(message) ||
    message.jsonrpc !== "2.0" ||
    typeof message.method !== "string" ||
    (message.id !== undefined &&
      typeof message.id !== "string" &&
      typeof message.id !== "number") ||
    (message.params !== undefined && !isObject(message.params))
  ) {
    throw new McpError(ErrorCode.InvalidRequest, "Expected a single JSON-RPC 2.0 request");
  }
  return {
    id: message.id as string | number | undefined,
    method: message.method,
    params: (message.params as Record<string, unknown> | undefined) ?? {},
  };
}

/** Values that are not plain ASCII arrive as `=?base64?...?=`. */
function decodeHeader(value: string): string {
  const match = /^=\?base64\?(.*)\?=$/.exec(value);
  return match ? Buffer.from(match[1], "base64").toString("utf8") : value;
}

/** Proxies route on these headers, so they have to agree with what the body will execute. */
function assertHeadersMatch(request: JsonRpcRequest, headers: Headers, bodyVersion: unknown): void {
  const expected: [string, unknown][] = [
    ["MCP-Protocol-Version", bodyVersion],
    ["Mcp-Method", request.method],
  ];
  if (request.method === "tools/call") expected.push(["Mcp-Name", request.params.name]);
  if (request.method === "resources/read") expected.push(["Mcp-Name", request.params.uri]);

  for (const [name, value] of expected) {
    const header = headers.get(name);
    if (header === null) {
      throw new McpError(ErrorCode.HeaderMismatch, `Header mismatch: ${name} is required`);
    }
    if (decodeHeader(header) !== value) {
      throw new McpError(
        ErrorCode.HeaderMismatch,
        `Header mismatch: ${name} differs from the body`
      );
    }
  }
}

/** Determine which generation of the protocol a request uses. */
function negotiate(request: JsonRpcRequest, headers: Headers): "modern" | "legacy" {
  const meta = isObject(request.params._meta) ? request.params._meta : {};
  const headerVersion = headers.get("MCP-Protocol-Version");
  const bodyVersion = meta[META_VERSION];
  // `initialize` carries its version in the params and negotiates instead of failing.
  if (request.method === "initialize" && bodyVersion === undefined) return "legacy";

  const version = bodyVersion ?? headerVersion ?? "2025-03-26";
  if (typeof version !== "string" || !SUPPORTED_VERSIONS.includes(version)) {
    throw new McpError(ErrorCode.UnsupportedProtocolVersion, "Unsupported protocol version", {
      supported: SUPPORTED_VERSIONS,
      requested: version,
    });
  }
  if (version !== MODERN_VERSION && headerVersion !== MODERN_VERSION) return "legacy";
  assertHeadersMatch(request, headers, bodyVersion);
  return "modern";
}

async function callTool<Context>(
  server: McpServer<Context>,
  params: Record<string, unknown>,
  context: Context
) {
  const tool = server.tools.find((item) => item.name === params.name);
  if (!tool) throw new McpError(ErrorCode.InvalidParams, `Unknown tool: ${String(params.name)}`);
  try {
    const structuredContent = await tool.call(params.arguments ?? {}, context);
    return {
      content: [{ type: "text", text: JSON.stringify(structuredContent, null, 2) }],
      structuredContent,
      isError: false,
    };
  } catch (error) {
    if (!(error instanceof ToolError)) throw error;
    return { content: [{ type: "text", text: error.message }], isError: true };
  }
}

async function dispatch<Context>(
  server: McpServer<Context>,
  request: JsonRpcRequest,
  context: Context,
  era: "modern" | "legacy"
): Promise<Record<string, unknown>> {
  const { method, params } = request;
  const capabilities = { tools: {}, resources: {} };
  const cache = (ttlMs: number, cacheScope: "public" | "private") =>
    era === "modern" ? { ttlMs, cacheScope } : {};

  switch (method) {
    case "tools/list":
      return {
        tools: server.tools.map(({ call: _, ...definition }) => definition),
        ...cache(LIST_TTL_MS, "public"),
      };
    case "tools/call":
      return callTool(server, params, context);
    case "resources/list":
      return {
        resources: server.resources.map(({ read: _, ...definition }) => definition),
        ...cache(LIST_TTL_MS, "public"),
      };
    case "resources/templates/list":
      return { resourceTemplates: [], ...cache(LIST_TTL_MS, "public") };
    case "resources/read": {
      const resource = server.resources.find((item) => item.uri === params.uri);
      if (!resource) {
        throw new McpError(
          era === "modern" ? ErrorCode.InvalidParams : -32002,
          "Resource not found",
          { uri: params.uri }
        );
      }
      const text = await resource.read(context);
      return {
        contents: [{ uri: resource.uri, mimeType: resource.mimeType, text }],
        ...cache(0, "private"),
      };
    }
  }

  if (era === "modern" && method === "server/discover") {
    return {
      supportedVersions: SUPPORTED_VERSIONS,
      capabilities,
      _meta: { [META_SERVER_INFO]: server.info },
      instructions: server.instructions,
      ...cache(LIST_TTL_MS, "public"),
    };
  }
  if (era === "legacy" && method === "initialize") {
    const requested = String(params.protocolVersion);
    return {
      protocolVersion: (LEGACY_VERSIONS as readonly string[]).includes(requested)
        ? requested
        : LEGACY_VERSIONS[0],
      capabilities,
      serverInfo: server.info,
      instructions: server.instructions,
    };
  }
  if (era === "legacy" && method === "ping") return {};

  throw new McpError(ErrorCode.MethodNotFound, `Method not found: ${method}`);
}

/** Handle one authenticated POST body. Never throws. */
export async function handleMcpMessage<Context>(
  server: McpServer<Context>,
  rawBody: string,
  headers: Headers,
  context: Context
): Promise<McpReply> {
  let id: string | number | null = null;
  let era: "modern" | "legacy" = "legacy";
  try {
    let message: unknown;
    try {
      message = JSON.parse(rawBody);
    } catch {
      throw new McpError(ErrorCode.ParseError, "Invalid JSON");
    }
    const request = parseRequest(message);
    // Notifications are acknowledged and never answered, not even with an error.
    if (request.id === undefined) return { status: 202 };
    id = request.id;
    era = negotiate(request, headers);

    const result = await dispatch(server, request, context, era);
    return {
      status: 200,
      body: {
        jsonrpc: "2.0",
        id,
        result: era === "modern" ? { resultType: "complete", ...result } : result,
      },
    };
  } catch (error) {
    if (error instanceof McpError) {
      return {
        status: httpStatus(error.code, era),
        body: errorBody(id, error.code, error.message, error.data),
      };
    }
    console.error("[MCP] Internal error:", error);
    return { status: 500, body: errorBody(id, ErrorCode.InternalError, "Internal error") };
  }
}

function httpStatus(code: number, era: "modern" | "legacy"): number {
  switch (code) {
    case ErrorCode.ParseError:
    case ErrorCode.InvalidRequest:
    case ErrorCode.HeaderMismatch:
    case ErrorCode.UnsupportedProtocolVersion:
      return 400;
    case ErrorCode.MethodNotFound:
      // Legacy clients read 404 as "session expired", so they get the error in a normal reply.
      return era === "modern" ? 404 : 200;
    default:
      return 200;
  }
}
