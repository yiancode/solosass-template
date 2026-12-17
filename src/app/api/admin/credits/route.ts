import { type NextRequest, NextResponse } from "next/server";
import { addCredits } from "@/lib/ai/credits";
import { recordAuditEvent } from "@/lib/audit";
import { auth } from "@/lib/auth";

export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session || session.user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { userId, amount } = await request.json();

  if (!userId || !amount || amount <= 0) {
    return NextResponse.json({ error: "Invalid parameters" }, { status: 400 });
  }

  await addCredits(userId, amount, "admin_adjust", `Admin grant by ${session.user.email}`);

  recordAuditEvent({
    action: "admin.credits_granted",
    actorId: session.user.id,
    targetType: "user",
    targetId: userId,
    metadata: { amount },
    headers: request.headers,
  });

  return NextResponse.json({ success: true });
}
