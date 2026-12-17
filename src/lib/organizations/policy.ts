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
