import { buildLlmsFullTxt, textResponse } from "@/lib/llms";

export const dynamic = "force-static";

/** GET /llms-full.txt — all docs and articles as Markdown in one file */
export function GET() {
  return textResponse(buildLlmsFullTxt());
}
