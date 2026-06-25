import { and, eq } from "drizzle-orm";
import { type NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { session, wechatLoginSession } from "@/db/schema/auth";
import { appendSessionCookie } from "@/lib/auth/session-cookie";

export async function POST(request: NextRequest) {
  const { sceneId, loginToken } = (await request.json()) as {
    sceneId?: string;
    loginToken?: string;
  };

  if (!sceneId || !loginToken) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const [loginSession] = await db
    .select()
    .from(wechatLoginSession)
    .where(
      and(
        eq(wechatLoginSession.id, sceneId),
        eq(wechatLoginSession.code, loginToken),
        eq(wechatLoginSession.status, "confirmed")
      )
    )
    .limit(1);

  if (!loginSession || new Date() > loginSession.expiresAt) {
    return NextResponse.json({ error: "Login session expired" }, { status: 410 });
  }

  const [authSession] = await db
    .select()
    .from(session)
    .where(eq(session.token, loginToken))
    .limit(1);

  if (!authSession || new Date() > authSession.expiresAt) {
    return NextResponse.json({ error: "Auth session expired" }, { status: 410 });
  }

  await db
    .update(wechatLoginSession)
    .set({ status: "used" })
    .where(eq(wechatLoginSession.id, sceneId));

  const response = NextResponse.json({ success: true });
  appendSessionCookie(response, loginToken);
  return response;
}
