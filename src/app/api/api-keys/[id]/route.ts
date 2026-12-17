import { and, eq } from "drizzle-orm";
import { type NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { apiKey } from "@/db/schema/api-keys";
import { recordAuditEvent } from "@/lib/audit";
import { auth } from "@/lib/auth";

/** DELETE /api/api-keys/[id] — revoke a key */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;

  const [deleted] = await db
    .delete(apiKey)
    .where(and(eq(apiKey.id, id), eq(apiKey.userId, session.user.id)))
    .returning({ id: apiKey.id });

  if (!deleted) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  recordAuditEvent({
    action: "api_key.revoked",
    actorId: session.user.id,
    targetType: "api_key",
    targetId: id,
    headers: request.headers,
  });

  return NextResponse.json({ success: true });
}
