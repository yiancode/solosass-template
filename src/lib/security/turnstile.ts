const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export interface TurnstileResult {
  success: boolean;
  /** True when Turnstile is not configured and the check was bypassed */
  skipped: boolean;
  errorCodes: string[];
}

/**
 * Verify a Cloudflare Turnstile token server-side.
 *
 * Without TURNSTILE_SECRET_KEY the check is bypassed so local development needs no Cloudflare
 * account. Once a secret is set, anything other than a positive answer from Cloudflare fails.
 */
export async function verifyTurnstileToken(
  token: string | null | undefined,
  ip?: string | null
): Promise<TurnstileResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return { success: true, skipped: true, errorCodes: [] };
  if (!token) return { success: false, skipped: false, errorCodes: ["missing-input-response"] };

  try {
    const res = await fetch(SITEVERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret, response: token, ...(ip && { remoteip: ip }) }),
      signal: AbortSignal.timeout(5000),
    });
    const data = (await res.json()) as { success?: boolean; "error-codes"?: string[] };
    return {
      success: data.success === true,
      skipped: false,
      errorCodes: data["error-codes"] ?? [],
    };
  } catch (error) {
    console.error("[Turnstile] Verification request failed:", error);
    return { success: false, skipped: false, errorCodes: ["internal-error"] };
  }
}
