import { and, desc, sql } from "drizzle-orm";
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
  const requested = Number(url.searchParams.get("page"));
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
  const limit = 50;
  // Filter before pagination so an empty page never hides a later match.
  const rows = await db
    .select()
    .from(webhookLog)
    .where(
      and(
        provider ? sql`${webhookLog.provider} = ${provider}` : undefined,
        status ? sql`${webhookLog.status} = ${status}` : undefined
      )
    )
    .orderBy(desc(webhookLog.createdAt), desc(webhookLog.id))
    .limit(limit + 1)
    .offset((page - 1) * limit);

  return NextResponse.json({ logs: rows.slice(0, limit), page, hasMore: rows.length > limit });
}
