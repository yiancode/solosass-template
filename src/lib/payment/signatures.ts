import { createHmac, timingSafeEqual } from "node:crypto";

const TIMESTAMP_TOLERANCE_SECONDS = 5 * 60;

export class InvalidSignatureError extends Error {
  constructor(reason: string) {
    super(`Invalid webhook signature: ${reason}`);
    this.name = "InvalidSignatureError";
  }
}

function safeEqual(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Verify a bare hex HMAC-SHA256 of the body (Creem). */
export function verifyHexHmac(body: string, signature: string | null, secret: string): void {
  const expected = createHmac("sha256", secret).update(body).digest();
  if (!signature || !safeEqual(expected, Buffer.from(signature, "hex"))) {
    throw new InvalidSignatureError("digest mismatch");
  }
}

/** Key derivation defined by the Standard Webhooks spec: base64 after an optional `whsec_`. */
export function standardWebhookKey(secret: string): Buffer {
  return Buffer.from(secret.replace(/^whsec_/, ""), "base64");
}

/**
 * Verify a Standard Webhooks delivery (https://www.standardwebhooks.com).
 *
 * @param keys - Accepted signing keys; more than one when a gateway has changed its key scheme
 * @returns the `webhook-id`, which is stable across redeliveries
 */
export function verifyStandardWebhook(
  body: string,
  headers: Headers,
  keys: Buffer[],
  now = Date.now()
): string {
  const id = headers.get("webhook-id");
  const timestamp = headers.get("webhook-timestamp");
  const signatures = headers.get("webhook-signature");
  if (!id || !timestamp || !signatures) throw new InvalidSignatureError("missing headers");

  // Rejecting old timestamps keeps a captured delivery from being replayed later.
  const age = Math.abs(now / 1000 - Number(timestamp));
  if (!(age <= TIMESTAMP_TOLERANCE_SECONDS)) {
    throw new InvalidSignatureError("timestamp outside tolerance");
  }

  const candidates = signatures
    .split(" ")
    .filter((item) => item.startsWith("v1,"))
    .map((item) => Buffer.from(item.slice(3), "base64"));

  const valid = keys
    .filter((key) => key.length > 0)
    .some((key) => {
      const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest();
      return candidates.some((candidate) => safeEqual(expected, candidate));
    });
  if (!valid) throw new InvalidSignatureError("digest mismatch");

  return id;
}
