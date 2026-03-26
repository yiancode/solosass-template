import { desc, eq } from "drizzle-orm";
import { type NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { webhookLog } from "@/db/schema/webhooks";
import { auth } from "@/lib/auth";

/** GET /api/admin/webhooks — list webhook logs */
export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session || session.user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(request.url);
  const provider = url.searchParams.get("provider");
  const status = url.searchParams.get("status");
  const page = Math.max(1, Number(url.searchParams.get("page") || "1"));
  const limit = 50;
  const offset = (page - 1) * limit;

  const query = db
    .select()
    .from(webhookLog)
    .orderBy(desc(webhookLog.createdAt))
    .limit(limit)
    .offset(offset);

  const logs = await query;

  // Simple client-side filtering for provider/status (small dataset expected)
  const filtered = logs.filter((log) => {
    if (provider && log.provider !== provider) return false;
    if (status && log.status !== status) return false;
    return true;
  });

  return NextResponse.json({ logs: filtered, page });
}
