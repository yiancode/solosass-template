import { createHash } from "node:crypto";
import { and, eq, gt, isNull, lt, or } from "drizzle-orm";
import { db } from "@/db";
import { apiKey } from "@/db/schema/api-keys";
import { user } from "@/db/schema/auth";

/** Only touch `lastUsedAt` this often, to avoid a write on every request. */
const LAST_USED_RESOLUTION_MS = 60 * 1000;

export interface ApiKeyUser {
  id: string;
  email: string;
  apiKeyId: string;
}

/** Extract the key from an `Authorization: Bearer sk-...` header. */
export function parseBearerKey(header: string | null): string | null {
  const match = /^Bearer\s+(sk-[0-9a-f]{64})$/i.exec(header?.trim() ?? "");
  return match ? match[1] : null;
}

/** Resolve an API key to its user. Null if the key is unknown or expired, or the user is banned. */
export async function authenticateApiKey(header: string | null): Promise<ApiKeyUser | null> {
  const key = parseBearerKey(header);
  if (!key) return null;

  const now = new Date();
  const [row] = await db
    .select({ id: user.id, email: user.email, banned: user.banned, apiKeyId: apiKey.id })
    .from(apiKey)
    .innerJoin(user, eq(user.id, apiKey.userId))
    .where(
      and(
        eq(apiKey.keyHash, createHash("sha256").update(key).digest("hex")),
        or(isNull(apiKey.expiresAt), gt(apiKey.expiresAt, now))
      )
    );
  if (!row || row.banned) return null;

  await db
    .update(apiKey)
    .set({ lastUsedAt: now })
    .where(
      and(
        eq(apiKey.id, row.apiKeyId),
        or(
          isNull(apiKey.lastUsedAt),
          lt(apiKey.lastUsedAt, new Date(now.getTime() - LAST_USED_RESOLUTION_MS))
        )
      )
    );
  return { id: row.id, email: row.email, apiKeyId: row.apiKeyId };
}
