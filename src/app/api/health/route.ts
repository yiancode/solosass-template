import { getTableColumns, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  account,
  aiChat,
  aiMessage,
  aiUsageLog,
  apiKey,
  coupon,
  couponRedemption,
  creditAccount,
  creditBatch,
  creditTransaction,
  organization,
  organizationInvite,
  organizationMember,
  rateLimitBucket,
  session,
  subscription,
  user,
  webhookEvent,
} from "@/db/schema";

export const dynamic = "force-dynamic";
const TIMEOUT_MS = 3000;

// Resolve the columns from the actual schema, without reading application data.
const tables = [
  user,
  session,
  account,
  apiKey,
  creditAccount,
  creditBatch,
  creditTransaction,
  coupon,
  couponRedemption,
  organization,
  organizationMember,
  organizationInvite,
  subscription,
  webhookEvent,
  aiChat,
  aiMessage,
  aiUsageLog,
  rateLimitBucket,
];
const schemaProbe = sql.join(
  tables.map((table) => {
    const columns = sql.join(Object.values(getTableColumns(table)), sql`, `);
    return sql`select 1 from (select ${columns} from ${table} limit 0) as probe`;
  }),
  sql` union all `
);

/** Public connectivity probe. Deployment checks also require the core schema. */
export async function GET(request: Request) {
  const strict = new URL(request.url).searchParams.get("strict") === "1";
  const headers = { "Cache-Control": "no-store" };
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      db.execute(strict ? schemaProbe : sql`select 1`),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("Database timed out")), TIMEOUT_MS);
      }),
    ]);
    return Response.json(
      { data: { status: "ok", ...(strict ? { schema: "ok" } : {}) } },
      { headers }
    );
  } catch {
    return Response.json({ error: "Database unavailable" }, { status: 503, headers });
  } finally {
    clearTimeout(timer);
  }
}
