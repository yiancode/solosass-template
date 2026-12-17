import type { NextRequest } from "next/server";
import { z } from "zod";
import { recordAuditEvent } from "@/lib/audit";
import { listMembers, removeMember, requireOrgRole, updateMemberRole } from "@/lib/organizations";
import { withSession } from "@/lib/organizations/api";
import { ORGANIZATION_ROLES } from "@/lib/organizations/policy";

type Context = { params: Promise<{ orgId: string }> };

const updateSchema = z.object({ userId: z.string().min(1), role: z.enum(ORGANIZATION_ROLES) });
const removeSchema = z.object({ userId: z.string().min(1) });

/** GET /api/organizations/[orgId]/members */
export function GET(request: NextRequest, { params }: Context) {
  return withSession(request, async ({ user }) => {
    const { orgId } = await params;
    await requireOrgRole(orgId, user.id);
    return listMembers(orgId);
  });
}

/** PATCH /api/organizations/[orgId]/members — change a member's role */
export function PATCH(request: NextRequest, { params }: Context) {
  return withSession(request, async ({ user }) => {
    const { orgId } = await params;
    const { userId, role } = updateSchema.parse(await request.json());
    await updateMemberRole({ organizationId: orgId, actorId: user.id, targetId: userId, role });
    recordAuditEvent({
      action: "org.member_role_changed",
      actorId: user.id,
      organizationId: orgId,
      targetType: "user",
      targetId: userId,
      metadata: { role },
      headers: request.headers,
    });
    return { userId, role };
  });
}

/** DELETE /api/organizations/[orgId]/members — remove a member, or leave with your own ID */
export function DELETE(request: NextRequest, { params }: Context) {
  return withSession(request, async ({ user }) => {
    const { orgId } = await params;
    const { userId } = removeSchema.parse(await request.json());
    await removeMember({ organizationId: orgId, actorId: user.id, targetId: userId });
    recordAuditEvent({
      action: "org.member_removed",
      actorId: user.id,
      organizationId: orgId,
      targetType: "user",
      targetId: userId,
      headers: request.headers,
    });
    return { userId };
  });
}
