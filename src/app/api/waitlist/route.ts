import { nanoid } from "nanoid";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { waitlistEntry } from "@/db/schema/waitlist";
import { routing } from "@/i18n/routing";
import { checkRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/security/request";
import { verifyTurnstileToken } from "@/lib/security/turnstile";

const LIMIT = { maxRequests: 5, windowSeconds: 10 * 60 };

const schema = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  source: z.string().trim().max(64).optional(),
  locale: z.enum(routing.locales).optional(),
  metadata: z
    .record(z.string().max(40), z.string().max(200))
    .refine((value) => Object.keys(value).length <= 10)
    .optional(),
  turnstileToken: z.string().max(2048).nullish(),
});

/**
 * POST /api/waitlist — join the waitlist. Public by design.
 * Duplicates get the same answer as new entries, so the list cannot be probed for emails.
 */
export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const limit = await checkRateLimit(`waitlist:${ip ?? "unknown"}`, LIMIT);
  if (!limit.success) {
    return NextResponse.json(
      { error: "Too many requests", code: "rate_limited" },
      { status: 429, headers: rateLimitHeaders(limit, LIMIT.maxRequests) }
    );
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request", code: "invalid" }, { status: 400 });
  }
  const { turnstileToken, ...entry } = parsed.data;

  const challenge = await verifyTurnstileToken(turnstileToken, ip);
  if (!challenge.success) {
    return NextResponse.json({ error: "Verification failed", code: "challenge" }, { status: 403 });
  }

  try {
    await db
      .insert(waitlistEntry)
      .values({ id: nanoid(), ...entry })
      .onConflictDoNothing({ target: waitlistEntry.email });
    return NextResponse.json({ data: { joined: true } });
  } catch (error) {
    console.error("[Waitlist] Error:", error);
    return NextResponse.json({ error: "Request failed" }, { status: 500 });
  }
}
