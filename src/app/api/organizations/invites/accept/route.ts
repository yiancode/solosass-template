import type { NextRequest } from "next/server";
import { z } from "zod";
import { recordAuditEvent } from "@/lib/audit";
import { acceptInvite } from "@/lib/organizations";
import { withSession } from "@/lib/organizations/api";

const schema = z.object({ token: z.string().min(1).max(128) });

/** POST /api/organizations/invites/accept — join a workspace with an invite token */
export function POST(request: NextRequest) {
  return withSession(request, async ({ user }) => {
    const { token } = schema.parse(await request.json());
    const joined = await acceptInvite(token, user);
    recordAuditEvent({
      action: "org.invite_accepted",
      actorId: user.id,
      organizationId: joined.organizationId,
      targetType: "user",
      targetId: user.id,
      metadata: { role: joined.role },
      headers: request.headers,
    });
    return joined;
  });
}
