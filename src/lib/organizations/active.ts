import { cookies } from "next/headers";
import { listOrganizations } from "./index";

export const ACTIVE_ORG_COOKIE = "active_org";

/**
 * Workspaces of a user and the one picked in the switcher.
 * The cookie is only a preference: it is checked against actual memberships on every read.
 */
export async function getWorkspaces(userId: string) {
  const [organizations, cookieStore] = await Promise.all([listOrganizations(userId), cookies()]);
  const activeId = cookieStore.get(ACTIVE_ORG_COOKIE)?.value;
  return { organizations, active: organizations.find((org) => org.id === activeId) ?? null };
}
