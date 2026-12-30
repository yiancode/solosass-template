import { siteConfig } from "@/config/site.config";
import { isFeatureEnabled } from "@/lib/features";
import { handleMcpPost } from "@/lib/mcp/http";
import { mcpServer } from "@/lib/mcp/server";

export const maxDuration = 60;

/**
 * MCP server (Streamable HTTP). Authenticate with an API key from /settings/api-keys:
 *
 *   claude mcp add --transport http solosaas https://your-app.com/api/mcp \
 *     --header "Authorization: Bearer sk-..."
 */
export function POST(request: Request) {
  if (!isFeatureEnabled("mcp")) {
    return Response.json({ error: "MCP server is disabled" }, { status: 404 });
  }
  return handleMcpPost(request, { server: mcpServer, appUrl: siteConfig.url });
}

/** No server-initiated stream and no sessions, so the other transport methods are not supported. */
function methodNotAllowed() {
  return Response.json(
    { error: "Method not allowed" },
    { status: 405, headers: { Allow: "POST" } }
  );
}

export { methodNotAllowed as DELETE, methodNotAllowed as GET };
