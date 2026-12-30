import { createHash, randomBytes } from "node:crypto";
import { and, asc, count, eq, gt, isNull } from "drizzle-orm";
import { customAlphabet, nanoid } from "nanoid";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import {
  type OrganizationRole,
  organization,
  organizationInvite,
  organizationMember,
} from "@/db/schema/organizations";
import {
  canChangeRole,
  canRemoveMember,
  hasRole,
  INVITE_EXPIRY_DAYS,
  organizationSlug,
} from "./policy";

const MAX_OWNED_ORGANIZATIONS = 10;

export type OrganizationErrorCode =
  | "not_found"
  | "forbidden"
  | "last_owner"
  | "already_member"
  | "invite_invalid"
  | "invite_wrong_email"
  | "limit_reached";

const ERROR_STATUS: Record<OrganizationErrorCode, number> = {
  not_found: 404,
  forbidden: 403,
  last_owner: 409,
  already_member: 409,
  invite_invalid: 410,
  invite_wrong_email: 403,
  limit_reached: 409,
};

/** Expected failure; `code` is stable so the UI can translate it. */
export class OrganizationError extends Error {
  readonly status: number;
  constructor(
    readonly code: OrganizationErrorCode,
    message: string
  ) {
    super(message);
    this.name = "OrganizationError";
    this.status = ERROR_STATUS[code];
  }
}

const slugSuffix = customAlphabet("abcdefghijklmnopqrstuvwxyz0123456789", 6);

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function listOrganizations(userId: string) {
  return db
    .select({
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
      role: organizationMember.role,
      createdAt: organization.createdAt,
    })
    .from(organizationMember)
    .innerJoin(organization, eq(organization.id, organizationMember.organizationId))
    .where(eq(organizationMember.userId, userId))
    .orderBy(asc(organization.createdAt));
}

export async function createOrganization(userId: string, name: string) {
  return db.transaction(async (tx) => {
    // Serialize quota checks for requests from the same account, even on an empty workspace list.
    await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for("update");
    const [{ owned }] = await tx
      .select({ owned: count() })
      .from(organizationMember)
      .where(and(eq(organizationMember.userId, userId), eq(organizationMember.role, "owner")));
    if (owned >= MAX_OWNED_ORGANIZATIONS) {
      throw new OrganizationError("limit_reached", "Workspace limit reached");
    }

    const [created] = await tx
      .insert(organization)
      .values({ id: nanoid(), name, slug: organizationSlug(name, slugSuffix()), createdBy: userId })
      .returning();
    await tx
      .insert(organizationMember)
      .values({ id: nanoid(), organizationId: created.id, userId, role: "owner" });
    return { ...created, role: "owner" as const };
  });
}

/**
 * Authorize a user for a workspace. Every workspace operation goes through this.
 *
 * Non-members get the same "not found" as for a workspace that does not exist.
 */
export async function requireOrgRole(
  organizationId: string,
  userId: string,
  required: OrganizationRole = "member"
): Promise<OrganizationRole> {
  const [member] = await db
    .select({ role: organizationMember.role })
    .from(organizationMember)
    .where(
      and(
        eq(organizationMember.organizationId, organizationId),
        eq(organizationMember.userId, userId)
      )
    );
  if (!member) throw new OrganizationError("not_found", "Workspace not found");
  if (!hasRole(member.role, required)) {
    throw new OrganizationError("forbidden", `Requires the ${required} role`);
  }
  return member.role;
}

export async function listMembers(organizationId: string) {
  return db
    .select({
      userId: user.id,
      name: user.name,
      email: user.email,
      image: user.image,
      role: organizationMember.role,
      joinedAt: organizationMember.createdAt,
    })
    .from(organizationMember)
    .innerJoin(user, eq(user.id, organizationMember.userId))
    .where(eq(organizationMember.organizationId, organizationId))
    .orderBy(asc(organizationMember.createdAt));
}

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Load the members an operation depends on, locking the owners first so that two concurrent
 * requests cannot each remove "the other" owner and leave the workspace without one.
 */
async function lockForChange(
  tx: Transaction,
  organizationId: string,
  actorId: string,
  targetId: string
) {
  const owners = await tx
    .select({ userId: organizationMember.userId })
    .from(organizationMember)
    .where(
      and(
        eq(organizationMember.organizationId, organizationId),
        eq(organizationMember.role, "owner")
      )
    )
    .orderBy(asc(organizationMember.id))
    .for("update");
  const roles = await tx
    .select({ userId: organizationMember.userId, role: organizationMember.role })
    .from(organizationMember)
    .where(eq(organizationMember.organizationId, organizationId));

  const actor = roles.find((row) => row.userId === actorId)?.role;
  if (!actor) throw new OrganizationError("not_found", "Workspace not found");
  const target = roles.find((row) => row.userId === targetId)?.role;
  if (!target) throw new OrganizationError("not_found", "Member not found");
  return { actor, target, isLastOwner: target === "owner" && owners.length <= 1 };
}

const memberRow = (organizationId: string, userId: string) =>
  and(eq(organizationMember.organizationId, organizationId), eq(organizationMember.userId, userId));

export async function updateMemberRole(params: {
  organizationId: string;
  actorId: string;
  targetId: string;
  role: OrganizationRole;
}): Promise<void> {
  const { organizationId, actorId, targetId, role } = params;
  await db.transaction(async (tx) => {
    const { actor, target, isLastOwner } = await lockForChange(
      tx,
      organizationId,
      actorId,
      targetId
    );
    if (!canChangeRole(actor, target, role)) {
      throw new OrganizationError("forbidden", "You cannot change this role");
    }
    if (isLastOwner && role !== "owner") {
      throw new OrganizationError("last_owner", "A workspace needs at least one owner");
    }
    await tx.update(organizationMember).set({ role }).where(memberRow(organizationId, targetId));
  });
}

export async function removeMember(params: {
  organizationId: string;
  actorId: string;
  targetId: string;
}): Promise<void> {
  const { organizationId, actorId, targetId } = params;
  await db.transaction(async (tx) => {
    const { actor, target, isLastOwner } = await lockForChange(
      tx,
      organizationId,
      actorId,
      targetId
    );
    if (!canRemoveMember(actor, target, actorId === targetId)) {
      throw new OrganizationError("forbidden", "You cannot remove this member");
    }
    if (isLastOwner) {
      throw new OrganizationError("last_owner", "A workspace needs at least one owner");
    }
    await tx.delete(organizationMember).where(memberRow(organizationId, targetId));
  });
}

export async function listPendingInvites(organizationId: string) {
  return db
    .select({
      id: organizationInvite.id,
      email: organizationInvite.email,
      role: organizationInvite.role,
      expiresAt: organizationInvite.expiresAt,
    })
    .from(organizationInvite)
    .where(
      and(
        eq(organizationInvite.organizationId, organizationId),
        isNull(organizationInvite.acceptedAt),
        gt(organizationInvite.expiresAt, new Date())
      )
    )
    .orderBy(asc(organizationInvite.createdAt));
}

async function lockInviteManager(tx: Transaction, orgId: string, actorId: string) {
  // Recheck at write time. A route-level check can precede a concurrent demotion.
  const [actor] = await tx
    .select({ role: organizationMember.role })
    .from(organizationMember)
    .where(memberRow(orgId, actorId))
    .for("share");
  if (!actor || !hasRole(actor.role, "admin"))
    throw new OrganizationError("forbidden", "Requires the admin role");
}

/**
 * Invite an email address. Inviting the same address again replaces the earlier link.
 *
 * @returns the plaintext token, which is not stored and cannot be recovered later
 */
export async function createInvite(params: {
  organizationId: string;
  invitedBy: string;
  email: string;
  role: "admin" | "member";
}) {
  const email = params.email.trim().toLowerCase();

  return db.transaction(async (tx) => {
    await lockInviteManager(tx, params.organizationId, params.invitedBy);
    const [existing] = await tx
      .select({ id: organizationMember.id })
      .from(organizationMember)
      .innerJoin(user, eq(user.id, organizationMember.userId))
      .where(
        and(eq(organizationMember.organizationId, params.organizationId), eq(user.email, email))
      );
    if (existing) throw new OrganizationError("already_member", "This person is already a member");

    const token = randomBytes(32).toString("base64url");
    const fields = {
      role: params.role,
      tokenHash: hashToken(token),
      invitedBy: params.invitedBy,
      expiresAt: new Date(Date.now() + INVITE_EXPIRY_DAYS * 24 * 60 * 60 * 1000),
      acceptedAt: null,
    };
    const [invite] = await tx
      .insert(organizationInvite)
      .values({ id: nanoid(), organizationId: params.organizationId, email, ...fields })
      .onConflictDoUpdate({
        target: [organizationInvite.organizationId, organizationInvite.email],
        set: fields,
      })
      .returning();
    return { invite, token };
  });
}

export async function revokeInvite(
  organizationId: string,
  inviteId: string,
  actorId: string
): Promise<void> {
  await db.transaction(async (tx) => {
    await lockInviteManager(tx, organizationId, actorId);
    const deleted = await tx
      .delete(organizationInvite)
      .where(
        and(
          eq(organizationInvite.id, inviteId),
          eq(organizationInvite.organizationId, organizationId),
          isNull(organizationInvite.acceptedAt)
        )
      )
      .returning({ id: organizationInvite.id });
    if (deleted.length === 0) throw new OrganizationError("not_found", "Invite not found");
  });
}

/**
 * Join a workspace with an invite link. The signed-in email must be verified and match the
 * invited one, so a forwarded or leaked link is useless to anyone else.
 */
export async function acceptInvite(
  token: string,
  invitee: { id: string; email: string; emailVerified: boolean }
) {
  return db.transaction(async (tx) => {
    const [invite] = await tx
      .select()
      .from(organizationInvite)
      .where(eq(organizationInvite.tokenHash, hashToken(token)))
      .for("update");
    if (!invite || invite.acceptedAt || invite.expiresAt <= new Date()) {
      throw new OrganizationError("invite_invalid", "This invite is invalid or has expired");
    }
    if (!invitee.emailVerified || invitee.email.toLowerCase() !== invite.email) {
      throw new OrganizationError("invite_wrong_email", "This invite is for another email address");
    }

    const [joined] = await tx
      .insert(organizationMember)
      .values({
        id: nanoid(),
        organizationId: invite.organizationId,
        userId: invitee.id,
        role: invite.role,
      })
      .onConflictDoNothing()
      .returning({ id: organizationMember.id });
    if (!joined) throw new OrganizationError("already_member", "Already a member");
    await tx
      .update(organizationInvite)
      .set({ acceptedAt: new Date() })
      .where(eq(organizationInvite.id, invite.id));
    return { organizationId: invite.organizationId, role: invite.role };
  });
}
