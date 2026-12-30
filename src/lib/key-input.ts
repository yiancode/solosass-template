import { z } from "zod";

const input = z.strictObject({
  name: z.string().trim().min(1).max(64).default("My API Key"),
  expiresAt: z.iso.datetime({ offset: true }).nullish(),
});

/** Omission means no expiry. A malformed payload must never silently issue a permanent key. */
export function parseKeyInput(value: unknown, now = Date.now()) {
  const parsed = input.safeParse(value);
  if (!parsed.success) return null;
  const expiresAt = parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null;
  if (expiresAt && !(expiresAt.getTime() > now)) return null;
  return { name: parsed.data.name, expiresAt };
}
