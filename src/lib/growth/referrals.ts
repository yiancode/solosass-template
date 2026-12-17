import { and, count, desc, eq, gte, ne, sql, sum } from "drizzle-orm";
import { customAlphabet, nanoid } from "nanoid";
import { siteConfig } from "@/config/site.config";
import { db } from "@/db";
import { referralCode, referralEvent } from "@/db/schema/referrals";
import { addCredits } from "@/lib/ai/credits";
import { recordAuditEvent } from "@/lib/audit";
import { calculateCommissionCents, parseReferralCode, readCookie } from "./commission";

/**
 * Referral engine: click → signup (pending) → verified email (rewarded) → payment (converted).
 *
 * Every step is idempotent, so hooks and webhooks may call them repeatedly.
 */

export const REFERRAL_COOKIE = "referral_code";

// No 0/o/1/l/i, so codes survive being read aloud or retyped.
const generateCode = customAlphabet("abcdefghjkmnpqrstuvwxyz23456789", 8);

export async function getOrCreateReferralCode(userId: string) {
  const [existing] = await db.select().from(referralCode).where(eq(referralCode.userId, userId));
  if (existing) return existing;

  await db
    .insert(referralCode)
    .values({ userId, code: generateCode() })
    .onConflictDoNothing({ target: referralCode.userId });
  const [created] = await db.select().from(referralCode).where(eq(referralCode.userId, userId));
  return created;
}

/** Count a visit through a referral link. Returns false if the code does not exist. */
export async function trackReferralClick(code: string): Promise<boolean> {
  const updated = await db
    .update(referralCode)
    .set({ clicks: sql`${referralCode.clicks} + 1` })
    .where(eq(referralCode.code, code))
    .returning({ userId: referralCode.userId });
  return updated.length > 0;
}

/** Tie a new user to the referrer whose code is in their cookie. */
export async function attributeSignup(
  newUserId: string,
  cookieHeader: string | null | undefined
): Promise<void> {
  if (!siteConfig.referrals.enabled) return;
  const code = parseReferralCode(readCookie(cookieHeader, REFERRAL_COOKIE));
  if (!code) return;

  await db.transaction(async (tx) => {
    const [referrer] = await tx
      .select({ userId: referralCode.userId })
      .from(referralCode)
      .where(eq(referralCode.code, code));
    if (!referrer || referrer.userId === newUserId) return;

    const inserted = await tx
      .insert(referralEvent)
      .values({ id: nanoid(), referrerId: referrer.userId, referredUserId: newUserId })
      .onConflictDoNothing()
      .returning({ id: referralEvent.id });
    if (inserted.length === 0) return;

    await tx
      .update(referralCode)
      .set({ signups: sql`${referralCode.signups} + 1` })
      .where(eq(referralCode.userId, referrer.userId));
  });
}

/**
 * Grant the signup rewards. Call once the referred user has proven to be real (verified email or
 * a payment); rewarding bare signups would pay out for throwaway accounts.
 */
export async function rewardReferral(referredUserId: string): Promise<void> {
  const config = siteConfig.referrals;
  if (!config.enabled) return;

  const [event] = await db
    .select()
    .from(referralEvent)
    .where(
      and(eq(referralEvent.referredUserId, referredUserId), eq(referralEvent.status, "pending"))
    );
  if (!event) return;

  const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [{ recent }] = await db
    .select({ recent: count() })
    .from(referralEvent)
    .where(
      and(
        eq(referralEvent.referrerId, event.referrerId),
        ne(referralEvent.status, "pending"),
        gte(referralEvent.createdAt, monthAgo)
      )
    );
  const referrerCredits = recent < config.maxRewardsPerMonth ? config.referrerCredits : 0;

  // Credits first: they are keyed, so a crash before the status update only repeats a no-op.
  const options = { expiryDays: config.creditExpiryDays };
  await addCredits(
    referredUserId,
    config.referredCredits,
    "referral_bonus",
    "Referral welcome bonus",
    { ...options, referenceId: `referral:${event.id}:referred` }
  );
  await addCredits(event.referrerId, referrerCredits, "referral_bonus", "Referral reward", {
    ...options,
    referenceId: `referral:${event.id}:referrer`,
  });

  const updated = await db
    .update(referralEvent)
    .set({ status: "rewarded", rewardCredits: referrerCredits, updatedAt: new Date() })
    .where(and(eq(referralEvent.id, event.id), eq(referralEvent.status, "pending")))
    .returning({ id: referralEvent.id });
  if (updated.length > 0) {
    recordAuditEvent({
      action: "credits.referral_bonus",
      targetType: "user",
      targetId: event.referrerId,
      metadata: { referralId: event.id, credits: referrerCredits },
    });
  }
}

/** Record the first payment of a referred user and the commission it earns. */
export async function recordReferralConversion(
  referredUserId: string,
  payment: { listPriceCents: number; paidCents?: number | null; currency?: string | null }
): Promise<void> {
  const config = siteConfig.referrals;
  if (!config.enabled) return;
  await rewardReferral(referredUserId);

  const commissionCents = calculateCommissionCents({ ...payment, rate: config.commissionRate });
  await db.transaction(async (tx) => {
    const now = new Date();
    const [converted] = await tx
      .update(referralEvent)
      .set({ status: "converted", commissionCents, convertedAt: now, updatedAt: now })
      .where(
        and(eq(referralEvent.referredUserId, referredUserId), ne(referralEvent.status, "converted"))
      )
      .returning({ referrerId: referralEvent.referrerId });
    if (!converted) return;
    await tx
      .update(referralCode)
      .set({ conversions: sql`${referralCode.conversions} + 1` })
      .where(eq(referralCode.userId, converted.referrerId));
  });
}

export async function getReferralOverview(userId: string) {
  const code = await getOrCreateReferralCode(userId);
  const [[totals], recent] = await Promise.all([
    db
      .select({
        rewardCredits: sum(referralEvent.rewardCredits).mapWith(Number),
        commissionCents: sum(referralEvent.commissionCents).mapWith(Number),
      })
      .from(referralEvent)
      .where(eq(referralEvent.referrerId, userId)),
    db
      .select({
        id: referralEvent.id,
        status: referralEvent.status,
        rewardCredits: referralEvent.rewardCredits,
        commissionCents: referralEvent.commissionCents,
        createdAt: referralEvent.createdAt,
      })
      .from(referralEvent)
      .where(eq(referralEvent.referrerId, userId))
      .orderBy(desc(referralEvent.createdAt))
      .limit(20),
  ]);
  return {
    code: code.code,
    link: `${siteConfig.url}/?ref=${code.code}`,
    clicks: code.clicks,
    signups: code.signups,
    conversions: code.conversions,
    rewardCredits: totals?.rewardCredits ?? 0,
    commissionCents: totals?.commissionCents ?? 0,
    recent,
  };
}
