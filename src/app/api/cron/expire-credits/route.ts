import { and, eq, gt, lte, sql } from "drizzle-orm";
import { nanoid } from "nanoid";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { creditAccount, creditBatch, creditTransaction } from "@/db/schema/credits";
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
      .select()
      .from(creditBatch)
      .where(and(lte(creditBatch.expiresAt, now), gt(creditBatch.remaining, 0)));

    let expiredCount = 0;
    let totalCreditsExpired = 0;

    for (const batch of expiredBatches) {
      const creditsToRemove = batch.remaining;
      totalCreditsExpired += creditsToRemove;

      // Zero out the batch
      await db.update(creditBatch).set({ remaining: 0 }).where(eq(creditBatch.id, batch.id));

      // Deduct from user balance
      await db
        .update(creditAccount)
        .set({
          balance: sql`GREATEST(0, ${creditAccount.balance} - ${creditsToRemove})`,
          updatedAt: now,
        })
        .where(eq(creditAccount.userId, batch.userId));

      // Get updated balance
      const [acc] = await db
        .select()
        .from(creditAccount)
        .where(eq(creditAccount.userId, batch.userId));

      // Log the expiry
      await db.insert(creditTransaction).values({
        id: nanoid(),
        userId: batch.userId,
        type: "expiry",
        amount: -creditsToRemove,
        balance: acc?.balance ?? 0,
        batchId: batch.id,
        description: `Expired ${creditsToRemove} credits from batch ${batch.source}`,
      });

      expiredCount++;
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
