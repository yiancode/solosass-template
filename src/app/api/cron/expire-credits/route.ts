import { and, gt, lte } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { creditBatch } from "@/db/schema/credits";
import { expireCreditBatch } from "@/lib/ai/credits";
import { purgeExpiredRateLimitBuckets } from "@/lib/rate-limit";

/**
 * Cron job: Clean up expired credit batches.
 * Moves remaining credits from expired batches and adjusts user balances.
 *
 * Vercel Cron: runs daily at 01:00 UTC
 */
export async function GET(request: Request) {
  // Verify cron secret
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const now = new Date();
    await purgeExpiredRateLimitBuckets(now);

    // Find expired batches with remaining credits
    const expiredBatches = await db
      .select({ id: creditBatch.id, userId: creditBatch.userId })
      .from(creditBatch)
      .where(and(lte(creditBatch.expiresAt, now), gt(creditBatch.remaining, 0)));

    let expiredCount = 0;
    let totalCreditsExpired = 0;

    for (const batch of expiredBatches) {
      const expired = await expireCreditBatch(batch.userId, batch.id, now);
      if (expired > 0) expiredCount++;
      totalCreditsExpired += expired;
    }

    return NextResponse.json({
      success: true,
      expiredBatches: expiredCount,
      totalCreditsExpired,
      timestamp: now.toISOString(),
    });
  } catch (error) {
    console.error("[Cron] Expire credits error:", error);
    return NextResponse.json({ error: "Cron job failed" }, { status: 500 });
  }
}
