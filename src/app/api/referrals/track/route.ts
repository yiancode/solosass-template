import { type NextRequest, NextResponse } from "next/server";
import { siteConfig } from "@/config/site.config";
import { parseReferralCode } from "@/lib/growth/commission";
import { REFERRAL_COOKIE, trackReferralClick } from "@/lib/growth/referrals";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/security/request";

/**
 * POST /api/referrals/track — remember a referral code and count the click.
 * Public by design: visitors have no session yet.
 */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const code = parseReferralCode(body?.code);
  if (!siteConfig.referrals.enabled || !code) {
    return NextResponse.json({ error: "Invalid referral code" }, { status: 400 });
  }

  // First touch wins: a later link does not take over an existing attribution.
  if (request.cookies.has(REFERRAL_COOKIE)) {
    return NextResponse.json({ data: { tracked: false } });
  }

  const ip = getClientIp(request.headers) ?? "unknown";
  const limit = await checkRateLimit(`referral:${ip}`, { maxRequests: 20, windowSeconds: 3600 });
  if (!limit.success) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

  if (!(await trackReferralClick(code))) {
    return NextResponse.json({ error: "Invalid referral code" }, { status: 404 });
  }

  const response = NextResponse.json({ data: { tracked: true } });
  response.cookies.set(REFERRAL_COOKIE, code, {
    httpOnly: true,
    // Lax, not strict: the cookie has to survive the redirect back from an OAuth provider.
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: siteConfig.referrals.cookieDays * 24 * 60 * 60,
  });
  return response;
}
