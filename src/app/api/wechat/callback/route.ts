import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { type NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { session, user, wechatLoginSession } from "@/db/schema/auth";
import { grantRegistrationCredits } from "@/lib/auth";
import { appendSessionCookie } from "@/lib/auth/session-cookie";

const WECHAT_APP_ID = process.env.WECHAT_APP_ID;
const WECHAT_APP_SECRET = process.env.WECHAT_APP_SECRET;
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

/**
 * GET /api/wechat/callback?code=xxx&state=sceneId
 * WeChat OAuth callback. Exchanges code for access_token, gets user info,
 * creates/finds user, creates Better Auth session, updates wechat_login_session.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const sceneId = searchParams.get("state");

  if (!code || !sceneId) {
    return NextResponse.redirect(`${APP_URL}/sign-in?error=invalid_request`);
  }

  if (!WECHAT_APP_ID || !WECHAT_APP_SECRET) {
    return NextResponse.redirect(`${APP_URL}/sign-in?error=wechat_not_configured`);
  }

  try {
    // 1. Find the login session
    const [loginSession] = await db
      .select()
      .from(wechatLoginSession)
      .where(eq(wechatLoginSession.id, sceneId));

    if (!loginSession || loginSession.status !== "waiting") {
      return NextResponse.redirect(`${APP_URL}/sign-in?error=session_invalid`);
    }

    if (new Date() > loginSession.expiresAt) {
      await db
        .update(wechatLoginSession)
        .set({ status: "expired" })
        .where(eq(wechatLoginSession.id, sceneId));
      return NextResponse.redirect(`${APP_URL}/sign-in?error=session_expired`);
    }

    // 2. Exchange code for access_token
    const tokenUrl = new URL("https://api.weixin.qq.com/sns/oauth2/access_token");
    tokenUrl.searchParams.set("appid", WECHAT_APP_ID);
    tokenUrl.searchParams.set("secret", WECHAT_APP_SECRET);
    tokenUrl.searchParams.set("code", code);
    tokenUrl.searchParams.set("grant_type", "authorization_code");

    const tokenRes = await fetch(tokenUrl.toString());
    const tokenData = await tokenRes.json();

    if (tokenData.errcode) {
      console.error("[WeChat Callback] Token error:", tokenData);
      return NextResponse.redirect(`${APP_URL}/sign-in?error=wechat_auth_failed`);
    }

    const { access_token, openid, unionid } = tokenData;

    // 3. Get user info from WeChat
    const userInfoUrl = new URL("https://api.weixin.qq.com/sns/userinfo");
    userInfoUrl.searchParams.set("access_token", access_token);
    userInfoUrl.searchParams.set("openid", openid);
    userInfoUrl.searchParams.set("lang", "zh_CN");

    const userInfoRes = await fetch(userInfoUrl.toString());
    const wechatUser = await userInfoRes.json();

    if (wechatUser.errcode) {
      console.error("[WeChat Callback] UserInfo error:", wechatUser);
      return NextResponse.redirect(`${APP_URL}/sign-in?error=wechat_userinfo_failed`);
    }

    // 4. Find or create user
    let createdNewUser = false;
    let appUser = await db.query.user.findFirst({
      where: eq(user.wechatOpenid, openid),
    });

    if (!appUser) {
      // Check by unionid if available
      if (unionid) {
        appUser = await db.query.user.findFirst({
          where: eq(user.wechatUnionid, unionid),
        });
      }
    }

    if (!appUser) {
      // Create new user
      const newUserId = nanoid();
      const [created] = await db
        .insert(user)
        .values({
          id: newUserId,
          name: wechatUser.nickname || "WeChat User",
          email: `wechat_${openid}@wechat.placeholder`,
          emailVerified: false,
          image: wechatUser.headimgurl,
          wechatOpenid: openid,
          wechatUnionid: unionid || null,
        })
        .returning();
      appUser = created;
      createdNewUser = true;
    } else {
      // Update WeChat fields if needed
      if (!appUser.wechatOpenid || !appUser.wechatUnionid) {
        const [updated] = await db
          .update(user)
          .set({
            wechatOpenid: appUser.wechatOpenid || openid,
            wechatUnionid: appUser.wechatUnionid || unionid || null,
            image: appUser.image || wechatUser.headimgurl,
          })
          .where(eq(user.id, appUser.id))
          .returning();
        appUser = updated;
      }
    }

    if (createdNewUser) {
      await grantRegistrationCredits({
        id: appUser.id,
        email: appUser.email,
        name: appUser.name,
      });
    }

    // 5. Create a Better Auth session directly in the DB
    const sessionToken = nanoid(32);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    await db.insert(session).values({
      id: nanoid(),
      userId: appUser.id,
      token: sessionToken,
      expiresAt,
      ipAddress: request.headers.get("x-forwarded-for") || undefined,
      userAgent: request.headers.get("user-agent") || undefined,
    });

    // 6. Update wechat_login_session with confirmed status and token
    await db
      .update(wechatLoginSession)
      .set({
        status: "confirmed",
        openid,
        code: sessionToken,
      })
      .where(eq(wechatLoginSession.id, sceneId));

    // Return a simple page that closes itself (mobile WeChat browser)
    const response = new NextResponse(
      `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Login Success</title></head>
<body>
<script>
  // Close the WeChat browser window
  window.close();
  // Fallback
  setTimeout(function() { window.location.href = "${APP_URL}"; }, 1000);
</script>
<p>Login successful! You can close this window.</p>
</body>
</html>`,
      {
        headers: { "Content-Type": "text/html" },
      }
    );
    appendSessionCookie(response, sessionToken);
    return response;
  } catch (error) {
    console.error("[WeChat Callback] Error:", error);
    return NextResponse.redirect(`${APP_URL}/sign-in?error=internal_error`);
  }
}
