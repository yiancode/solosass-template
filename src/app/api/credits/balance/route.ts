import { type NextRequest, NextResponse } from "next/server";
import { getBalance } from "@/lib/ai/credits";
import { auth } from "@/lib/auth";

/** GET /api/credits/balance — the current user's credit balance */
export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  return NextResponse.json({ data: { balance: await getBalance(session.user.id) } });
}
