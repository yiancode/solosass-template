import { and, eq, sql } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db } from "@/db";
import { coupon, couponRedemption } from "@/db/schema/coupons";
import { grantCreditsInTransaction } from "./credits";

/** Lock the coupon before checking capacity or previous claims, including the last available use. */
export async function redeemCoupon(userId: string, code: string) {
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(coupon).where(eq(coupon.code, code)).for("update");
    if (!row) return { error: "Invalid coupon code", status: 404 } as const;
    if (row.expiresAt && row.expiresAt <= new Date())
      return { error: "Coupon has expired", status: 400 } as const;
    if (row.maxUses !== null && row.usedCount >= row.maxUses)
      return { error: "Coupon has reached its usage limit", status: 400 } as const;
    const [claimed] = await tx
      .select({ id: couponRedemption.id })
      .from(couponRedemption)
      .where(and(eq(couponRedemption.couponId, row.id), eq(couponRedemption.userId, userId)));
    if (claimed) return { error: "You have already redeemed this coupon", status: 400 } as const;
    await tx.insert(couponRedemption).values({ id: nanoid(), couponId: row.id, userId });
    await tx
      .update(coupon)
      .set({ usedCount: sql`${coupon.usedCount} + 1` })
      .where(eq(coupon.id, row.id));
    await grantCreditsInTransaction(tx, userId, row.credits, "admin_adjust", "Coupon redemption", {
      referenceId: `coupon:${row.id}:${userId}`,
    });
    return { id: row.id, credits: row.credits } as const;
  });
}
