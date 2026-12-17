import { and, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { type NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { coupon, couponRedemption } from "@/db/schema/coupons";
import { addCredits } from "@/lib/ai/credits";
import { recordAuditEvent } from "@/lib/audit";
import { auth } from "@/lib/auth";

/**
 * POST /api/credits/redeem
 * Body: { code: string }
 */
export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let code: string;
  try {
    const body = await request.json();
    code = String(body.code || "")
      .trim()
      .toUpperCase();
    if (!code) throw new Error("empty");
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  // Find coupon
  const [c] = await db.select().from(coupon).where(eq(coupon.code, code));
  if (!c) {
    return NextResponse.json({ error: "Invalid coupon code" }, { status: 404 });
  }

  // Check expiry
  if (c.expiresAt && c.expiresAt < new Date()) {
    return NextResponse.json({ error: "Coupon has expired" }, { status: 400 });
  }

  // Check usage limit
  if (c.maxUses !== null && c.usedCount >= c.maxUses) {
    return NextResponse.json({ error: "Coupon has reached its usage limit" }, { status: 400 });
  }

  // Check if user already redeemed this coupon
  const [existing] = await db
    .select()
    .from(couponRedemption)
    .where(and(eq(couponRedemption.couponId, c.id), eq(couponRedemption.userId, session.user.id)));

  if (existing) {
    return NextResponse.json({ error: "You have already redeemed this coupon" }, { status: 400 });
  }

  // Record redemption + add credits in a transaction
  await db.transaction(async (tx) => {
    await tx.insert(couponRedemption).values({
      id: nanoid(),
      couponId: c.id,
      userId: session.user.id,
    });
    await tx
      .update(coupon)
      .set({ usedCount: c.usedCount + 1 })
      .where(eq(coupon.id, c.id));
  });

  // Add credits outside transaction (uses its own transaction internally)
  await addCredits(session.user.id, c.credits, "admin_adjust", `Redeemed coupon: ${code}`);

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
