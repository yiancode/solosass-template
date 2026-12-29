import { APIError } from "better-auth/api";
import { and, count, eq, inArray, ne, notExists, notLike, sql } from "drizzle-orm";
import { db } from "@/db";
import { organization, organizationMember } from "@/db/schema/organizations";
import { subscription } from "@/db/schema/subscriptions";
import { planAccountDeletion } from "@/lib/organizations/policy";
import { getPaymentProvider } from "@/lib/payment";
import { PRO_PASS_PREFIX } from "@/lib/payment/pro-pass";
import { willRenew } from "@/lib/payment/sync-plan";
import { DELETE_ACCOUNT_ERRORS } from "./delete-account-errors";

async function loadMemberships(userId: string) {
  const mine = await db
    .select({ organizationId: organizationMember.organizationId, role: organizationMember.role })
    .from(organizationMember)
    .where(eq(organizationMember.userId, userId));
  if (mine.length === 0) return [];

  const roles = new Map(mine.map((row) => [row.organizationId, row.role]));
  const counts = await db
    .select({
      organizationId: organizationMember.organizationId,
      memberCount: count(),
      ownerCount: count(sql`case when ${organizationMember.role} = 'owner' then 1 end`),
    })
    .from(organizationMember)
    .where(inArray(organizationMember.organizationId, [...roles.keys()]))
    .groupBy(organizationMember.organizationId);

  return counts.map((row) => ({ ...row, role: roles.get(row.organizationId) ?? "member" }));
}

/** Stop every subscription the user pays for from renewing, including ones bought for a workspace. */
async function cancelRenewingSubscriptions(userId: string) {
  const rows = await db
    .select({ provider: subscription.provider, providerId: subscription.providerId })
    .from(subscription)
    .where(
      and(
        eq(subscription.userId, userId),
        ne(subscription.status, "canceled"),
        // One-time passes have no gateway subscription to cancel.
        notLike(subscription.providerId, `${PRO_PASS_PREFIX}%`)
      )
    );

  for (const row of rows) {
    const gateway = getPaymentProvider(row.provider);
    try {
      // Our copy may lag behind the gateway, so ask it instead of trusting the stored status.
      if (willRenew(await gateway.getSubscription(row.providerId))) {
        await gateway.cancelSubscription(row.providerId);
      }
    } catch (error) {
      console.error(`[Account] Could not cancel ${row.provider} ${row.providerId}:`, error);
      throw APIError.from("BAD_GATEWAY", {
        code: DELETE_ACCOUNT_ERRORS.subscriptionCancelFailed,
        message: "Could not cancel your subscription. Cancel it from Billing, then try again.",
      });
    }
  }
}

/**
 * Better Auth `beforeDelete` hook. Rows that reference the user cascade when it is deleted; this
 * handles what a cascade cannot: workspaces that would lose their last owner or be left empty,
 * and subscriptions that would keep charging at the gateway.
 *
 * Throwing aborts the deletion, so the checks that can refuse run before anything is changed.
 */
export async function prepareAccountDeletion(userId: string): Promise<void> {
  const { deleteWorkspaces, lastOwnerOf } = planAccountDeletion(await loadMemberships(userId));
  if (lastOwnerOf.length > 0) {
    throw APIError.from("CONFLICT", {
      code: DELETE_ACCOUNT_ERRORS.lastWorkspaceOwner,
      message: "Make someone else an owner of your shared workspaces before deleting your account.",
    });
  }

  await cancelRenewingSubscriptions(userId);

  if (deleteWorkspaces.length > 0) {
    // Skip any workspace someone joined in the meantime. Members and invites cascade.
    const otherMembers = db
      .select({ id: organizationMember.id })
      .from(organizationMember)
      .where(
        and(
          eq(organizationMember.organizationId, organization.id),
          ne(organizationMember.userId, userId)
        )
      );
    await db
      .delete(organization)
      .where(and(inArray(organization.id, deleteWorkspaces), notExists(otherMembers)));
  }
}
