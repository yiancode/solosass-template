import * as crypto from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { type NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { apiKey } from "@/db/schema/api-keys";
import { recordAuditEvent } from "@/lib/audit";
import { auth } from "@/lib/auth";

/** Generate a cryptographically random API key, e.g. sk-abcdefgh... */
function generateApiKey(): { plaintext: string; hash: string; prefix: string } {
  const random = crypto.randomBytes(32).toString("hex");
  const plaintext = `sk-${random}`;
  const hash = crypto.createHash("sha256").update(plaintext).digest("hex");
  const prefix = plaintext.slice(0, 10); // "sk-" + 7 chars
  return { plaintext, hash, prefix };
}

/** GET /api/api-keys — list current user's keys */
export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const keys = await db
    .select({
      id: apiKey.id,
      keyPrefix: apiKey.keyPrefix,
      name: apiKey.name,
      lastUsedAt: apiKey.lastUsedAt,
      expiresAt: apiKey.expiresAt,
      createdAt: apiKey.createdAt,
    })
    .from(apiKey)
    .where(eq(apiKey.userId, session.user.id))
    .orderBy(desc(apiKey.createdAt));

  return NextResponse.json({ keys });
}

/** POST /api/api-keys — create a new key; plaintext returned only once */
export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let name = "My API Key";
  let expiresAt: Date | undefined;

  try {
    const body = await request.json();
    if (body.name) name = String(body.name).slice(0, 64);
    if (body.expiresAt) expiresAt = new Date(body.expiresAt);
  } catch {}

  const { plaintext, hash, prefix } = generateApiKey();
  const id = nanoid();

  await db.insert(apiKey).values({
    id,
    keyHash: hash,
    keyPrefix: prefix,
    userId: session.user.id,
    name,
    expiresAt: expiresAt ?? null,
  });

  recordAuditEvent({
    action: "api_key.created",
    actorId: session.user.id,
    targetType: "api_key",
    targetId: id,
    headers: request.headers,
  });

  return NextResponse.json({ id, key: plaintext, keyPrefix: prefix, name, createdAt: new Date() });
}
