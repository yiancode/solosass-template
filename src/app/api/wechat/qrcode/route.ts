import { nanoid } from "nanoid";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { wechatLoginSession } from "@/db/schema/auth";

const WECHAT_APP_ID = process.env.WECHAT_APP_ID;
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

/**
 * GET /api/wechat/qrcode
 * Creates a new WeChat login session and returns the OAuth authorize URL.
 * The frontend will display this as a QR code using a QR code library.
 */
export async function GET() {
  try {
    if (!WECHAT_APP_ID) {
      return NextResponse.json({ error: "WeChat login is not configured" }, { status: 503 });
    }

    const sceneId = nanoid(16);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

    // Build WeChat OAuth authorize URL
    const callbackUrl = `${APP_URL}/api/wechat/callback`;
    const authorizeUrl = new URL("https://open.weixin.qq.com/connect/oauth2/authorize");
    authorizeUrl.searchParams.set("appid", WECHAT_APP_ID);
    authorizeUrl.searchParams.set("redirect_uri", callbackUrl);
    authorizeUrl.searchParams.set("response_type", "code");
    authorizeUrl.searchParams.set("scope", "snsapi_userinfo");
    authorizeUrl.searchParams.set("state", sceneId);
    const qrcodeUrl = `${authorizeUrl.toString()}#wechat_redirect`;

    // Store session in DB
    await db.insert(wechatLoginSession).values({
      id: sceneId,
      status: "waiting",
      qrcodeUrl,
      expiresAt,
    });

    return NextResponse.json({
      sceneId,
      qrcodeUrl,
      expiresAt: expiresAt.toISOString(),
    });
  } catch (error) {
    console.error("[WeChat QRCode] Error:", error);
    return NextResponse.json({ error: "Failed to create QR code" }, { status: 500 });
  }
}
