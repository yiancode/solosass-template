import { sql } from "drizzle-orm";
import { db } from "@/db";

export const dynamic = "force-dynamic";

const TIMEOUT_MS = 3000;

/**
 * GET /api/health — readiness probe for load balancers and container platforms.
 *
 * Public on purpose, so it only says whether the app can reach its database.
 */
export async function GET() {
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      db.execute(sql`select 1`),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("Database timed out")), TIMEOUT_MS);
      }),
    ]);
    return Response.json({ data: { status: "ok" } }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[Health] Database check failed:", error);
    return Response.json(
      { error: "Database unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  } finally {
    clearTimeout(timer);
  }
}
