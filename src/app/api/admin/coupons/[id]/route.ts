import { eq } from "drizzle-orm";
import { type NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { coupon } from "@/db/schema/coupons";
import { recordAuditEvent } from "@/lib/audit";
import { auth } from "@/lib/auth";

/** DELETE /api/admin/coupons/[id] — delete a coupon */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session || session.user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;

  const [deleted] = await db.delete(coupon).where(eq(coupon.id, id)).returning({ id: coupon.id });

  if (!deleted) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  recordAuditEvent({
    action: "admin.coupon_deleted",
    actorId: session.user.id,
    targetType: "coupon",
    targetId: id,
    headers: request.headers,
  });

  return NextResponse.json({ success: true });
}
