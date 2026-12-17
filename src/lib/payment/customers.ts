import { eq } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import type { PaymentProviderName } from "./provider-names";

/** Column on `user` holding the customer ID for each gateway. */
export const CUSTOMER_ID_FIELD = {
  stripe: "stripeCustomerId",
  creem: "creemCustomerId",
  polar: "polarCustomerId",
  dodo: "dodoCustomerId",
} as const satisfies Record<PaymentProviderName, keyof typeof user.$inferSelect>;

export async function findUserIdByCustomer(
  provider: PaymentProviderName,
  customerId: string
): Promise<string | null> {
  const [row] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user[CUSTOMER_ID_FIELD[provider]], customerId));
  return row?.id ?? null;
}

/**
 * Remember the gateway's customer ID so the user can open the billing portal.
 * Never throws: failing to store it must not fail the payment itself.
 */
export async function saveCustomerId(
  provider: PaymentProviderName,
  userId: string,
  customerId: string
): Promise<void> {
  try {
    await db
      .update(user)
      .set({ [CUSTOMER_ID_FIELD[provider]]: customerId })
      .where(eq(user.id, userId));
  } catch (error) {
    console.error(`[Payment] Failed to save ${provider} customer ID:`, error);
  }
}
