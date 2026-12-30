import { eq } from "drizzle-orm";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { organization } from "@/db/schema/organizations";
import { recordAuditEvent } from "@/lib/audit";
import {
  createInvite,
  listPendingInvites,
  requireOrgRole,
  revokeInvite,
} from "@/lib/organizations";
import { withSession } from "@/lib/organizations/api";
import { checkRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { sendOrganizationInviteEmail } from "@/mail";

type Context = { params: Promise<{ orgId: string }> };

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
const INVITE_LIMIT = { maxRequests: 30, windowSeconds: 60 * 60 };

const createSchema = z.object({
  email: z.email().max(254),
  role: z.enum(["admin", "member"]).default("member"),
});
const revokeSchema = z.object({ inviteId: z.string().min(1) });

/** GET /api/organizations/[orgId]/invites — pending invites (admins only) */
export function GET(request: NextRequest, { params }: Context) {
  return withSession(request, async ({ user }) => {
    const { orgId } = await params;
    await requireOrgRole(orgId, user.id, "admin");
    return listPendingInvites(orgId);
  });
}

/** POST /api/organizations/[orgId]/invites — invite by email; the link is returned only once */
export async function POST(request: NextRequest, { params }: Context) {
  const { orgId } = await params;
  // Invites send email to arbitrary addresses, so cap them per workspace.
  let limited: NextResponse | undefined;

  const response = await withSession(request, async ({ user }) => {
    const input = createSchema.parse(await request.json());
    await requireOrgRole(orgId, user.id, "admin");

    const limit = await checkRateLimit(`org-invite:${orgId}`, INVITE_LIMIT);
    if (!limit.success) {
      limited = NextResponse.json(
        { error: "Too many invites", code: "rate_limited" },
        { status: 429, headers: rateLimitHeaders(limit, INVITE_LIMIT.maxRequests) }
      );
      return null;
    }

    const { invite, token } = await createInvite({
      organizationId: orgId,
      invitedBy: user.id,
      ...input,
    });
    const inviteUrl = `${APP_URL}/invite/${token}`;

    const [org] = await db
      .select({ name: organization.name })
      .from(organization)
      .where(eq(organization.id, orgId));
    await sendOrganizationInviteEmail(invite.email, user.name, org.name, inviteUrl);

    recordAuditEvent({
      action: "org.invite_created",
      actorId: user.id,
      organizationId: orgId,
      targetType: "invite",
      targetId: invite.id,
      metadata: { email: invite.email, role: invite.role },
      headers: request.headers,
    });
    return {
      id: invite.id,
      email: invite.email,
      role: invite.role,
      expiresAt: invite.expiresAt,
      inviteUrl,
    };
  });
  return limited ?? response;
}

/** DELETE /api/organizations/[orgId]/invites — revoke a pending invite */
export function DELETE(request: NextRequest, { params }: Context) {
  return withSession(request, async ({ user }) => {
    const { orgId } = await params;
    const { inviteId } = revokeSchema.parse(await request.json());
    await requireOrgRole(orgId, user.id, "admin");
    await revokeInvite(orgId, inviteId, user.id);
    recordAuditEvent({
      action: "org.invite_revoked",
      actorId: user.id,
      organizationId: orgId,
      targetType: "invite",
      targetId: inviteId,
      headers: request.headers,
    });
    return { inviteId };
  });
}
