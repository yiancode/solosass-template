import type { OrganizationRole } from "@/db/schema/organizations";

/** Role rules in one place. Pure, so the UI can use them to hide actions the API would refuse. */

const RANK: Record<OrganizationRole, number> = { member: 0, admin: 1, owner: 2 };

export const INVITE_EXPIRY_DAYS = 7;

export const ORGANIZATION_ROLES = ["owner", "admin", "member"] as const;

export function hasRole(role: OrganizationRole, required: OrganizationRole): boolean {
  return RANK[role] >= RANK[required];
}

/** Admins manage members and other admins; only owners touch or create owners. */
export function canChangeRole(
  actor: OrganizationRole,
  current: OrganizationRole,
  next: OrganizationRole
): boolean {
  if (actor === "owner") return true;
  return actor === "admin" && current !== "owner" && next !== "owner";
}

/** Anyone may leave; removing someone else follows the same rules as changing their role. */
export function canRemoveMember(
  actor: OrganizationRole,
  target: OrganizationRole,
  isSelf: boolean
): boolean {
  return isSelf || canChangeRole(actor, target, target);
}

export interface DeletingMembership {
  organizationId: string;
  role: OrganizationRole;
  /** Members of the workspace, including the user being deleted */
  memberCount: number;
  ownerCount: number;
}

/**
 * What deleting a user's account does to the workspaces they belong to. Workspaces nobody else
 * uses are deleted with them. A workspace with other members must keep an owner, so being its
 * last owner blocks the deletion until ownership has been handed over.
 */
export function planAccountDeletion(memberships: DeletingMembership[]): {
  deleteWorkspaces: string[];
  lastOwnerOf: string[];
} {
  const deleteWorkspaces: string[] = [];
  const lastOwnerOf: string[] = [];
  for (const membership of memberships) {
    if (membership.memberCount <= 1) deleteWorkspaces.push(membership.organizationId);
    else if (membership.role === "owner" && membership.ownerCount <= 1) {
      lastOwnerOf.push(membership.organizationId);
    }
  }
  return { deleteWorkspaces, lastOwnerOf };
}

/** URL-safe slug; the suffix keeps it unique without a lookup loop. */
export function organizationSlug(name: string, suffix: string): string {
  const base = name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `${base || "workspace"}-${suffix.toLowerCase()}`;
}
