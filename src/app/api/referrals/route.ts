import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getReferralOverview } from "@/lib/growth/referrals";

/** GET /api/referrals — the current user's referral link and funnel */
export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  return NextResponse.json({ data: await getReferralOverview(session.user.id) });
}
