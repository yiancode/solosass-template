import type { NextRequest } from "next/server";
import { z } from "zod";
import { recordAuditEvent } from "@/lib/audit";
import { createOrganization, listOrganizations } from "@/lib/organizations";
import { withSession } from "@/lib/organizations/api";

const createSchema = z.object({ name: z.string().trim().min(1).max(64) });

/** GET /api/organizations — workspaces the current user belongs to */
export function GET(request: NextRequest) {
  return withSession(request, ({ user }) => listOrganizations(user.id));
}

/** POST /api/organizations — create a workspace owned by the current user */
export function POST(request: NextRequest) {
  return withSession(request, async ({ user }) => {
    const { name } = createSchema.parse(await request.json());
    const organization = await createOrganization(user.id, name);
    recordAuditEvent({
      action: "org.created",
      actorId: user.id,
      organizationId: organization.id,
      targetType: "organization",
      targetId: organization.id,
      headers: request.headers,
    });
    return organization;
  });
}
