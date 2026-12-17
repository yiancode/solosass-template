import { buildLlmsTxt, textResponse } from "@/lib/llms";

export const dynamic = "force-static";

/** GET /llms.txt — a short, linked overview of the site for AI assistants */
export function GET() {
  return textResponse(buildLlmsTxt());
}
