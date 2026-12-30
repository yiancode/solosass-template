import { type NextRequest, NextResponse } from "next/server";
import { redeemCoupon } from "@/lib/ai/redeem";
import { recordAuditEvent } from "@/lib/audit";
import { auth } from "@/lib/auth";
import { checkRateLimit, rateLimitHeaders } from "@/lib/rate-limit";

/**
 * POST /api/credits/redeem
 * Body: { code: string }
 */
export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limit = await checkRateLimit(`coupon:${session.user.id}`, {
    maxRequests: 10,
    windowSeconds: 60,
  });
  if (!limit.success)
    return NextResponse.json(
      { error: "Too many attempts" },
      { status: 429, headers: rateLimitHeaders(limit, 10) }
    );
  const input = await request.json().catch(() => null);
  const code = typeof input?.code === "string" ? input.code.trim().toUpperCase() : "";
  if (!code) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const c = await redeemCoupon(session.user.id, code).catch(() => null);
  if (!c) return NextResponse.json({ error: "Coupon redemption failed" }, { status: 500 });
  if (c.error) return NextResponse.json({ error: c.error }, { status: c.status });

  recordAuditEvent({
    action: "credits.coupon_redeemed",
    actorId: session.user.id,
    targetType: "coupon",
    targetId: c.id,
    metadata: { credits: c.credits },
    headers: request.headers,
  });

  return NextResponse.json({ credits: c.credits });
}
