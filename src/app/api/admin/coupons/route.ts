import { desc, eq, and, count } from "drizzle-orm";
import { nanoid } from "nanoid";
import { type NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { coupon, couponRedemption } from "@/db/schema/coupons";
import { user } from "@/db/schema/auth";
import { auth } from "@/lib/auth";

/** GET /api/admin/coupons — list all coupons */
export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session || session.user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const coupons = await db
    .select()
    .from(coupon)
    .orderBy(desc(coupon.createdAt));

  return NextResponse.json({ coupons });
}

/** POST /api/admin/coupons — create a coupon */
export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session || session.user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let code: string;
  let credits: number;
  let maxUses: number | null = null;
  let expiresAt: Date | null = null;

  try {
    const body = await request.json();
    code = String(body.code || "")
      .trim()
      .toUpperCase();
    credits = Number(body.credits);
    if (!code || !credits || credits <= 0) throw new Error("invalid");
    if (body.maxUses) maxUses = Number(body.maxUses);
    if (body.expiresAt) expiresAt = new Date(body.expiresAt);
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  // Check code uniqueness
  const [existing] = await db.select().from(coupon).where(eq(coupon.code, code));
  if (existing) {
    return NextResponse.json({ error: "Coupon code already exists" }, { status: 409 });
  }

  const [created] = await db
    .insert(coupon)
    .values({
      id: nanoid(),
      code,
      credits,
      maxUses,
      expiresAt,
      createdBy: session.user.id,
    })
    .returning();

  return NextResponse.json({ coupon: created });
}
