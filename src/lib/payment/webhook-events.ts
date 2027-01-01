import { createHash } from "node:crypto";
import { and, eq, lt, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { webhookEvent } from "@/db/schema/webhooks";
import type { PaymentProviderName } from "./provider-names";

const PROCESSING_RETRY_MS = 15 * 60 * 1000;

function eventRowId(provider: PaymentProviderName, eventId: string) {
  const digest = createHash("sha256").update(eventId).digest("hex");
  return `${provider}:${digest}`;
}

/**
 * - `started`: this delivery owns the event and must process it
 * - `in_progress`: another delivery is working on it right now
 * - `done`: already processed
 */
type Lease = { id: string; state: "started"; claimedAt: Date };
type Claim = Lease | { id: string; state: "in_progress" | "done" };
export type WebhookEventState = Claim["state"];

export async function startWebhookEvent(
  provider: PaymentProviderName,
  eventId: string,
  eventType: string
): Promise<Claim> {
  const id = eventRowId(provider, eventId);
  const now = new Date();

  const [inserted] = await db
    .insert(webhookEvent)
    .values({
      id,
      provider,
      eventId,
      eventType,
      status: "processing",
      receivedAt: now,
      updatedAt: now,
    })
    // Only one retry may take over a failed or abandoned attempt. Advance
    // updatedAt even when two deliveries run within one clock millisecond.
    .onConflictDoUpdate({
      target: webhookEvent.id,
      set: {
        status: "processing",
        eventType,
        error: null,
        updatedAt: sql`greatest(excluded.updated_at, ${webhookEvent.updatedAt} + interval '1 millisecond')`,
      },
      setWhere: or(
        eq(webhookEvent.status, "failed"),
        and(
          eq(webhookEvent.status, "processing"),
          lt(webhookEvent.updatedAt, new Date(now.getTime() - PROCESSING_RETRY_MS))
        )
      ),
    })
    .returning({ claimedAt: webhookEvent.updatedAt });
  if (inserted) return { id, state: "started", claimedAt: inserted.claimedAt };
  // Allow simultaneous Creem checkout copies to observe the winning attempt.
  // Never acknowledge an unfinished or failed lease, even when the wait expires.
  const delays =
    provider === "creem" && eventType === "checkout.completed"
      ? [0, 25, 50, 100, 200, 400, 800]
      : [0];
  for (const delay of delays) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    const [existing] = await db
      .select({ status: webhookEvent.status })
      .from(webhookEvent)
      .where(eq(webhookEvent.id, id));
    if (existing?.status === "processed") return { id, state: "done" };
    if (existing?.status !== "processing") break;
  }
  return { id, state: "in_progress" };
}

function ownsAttempt(lease: Lease) {
  return and(
    eq(webhookEvent.id, lease.id),
    eq(webhookEvent.status, "processing"),
    eq(webhookEvent.updatedAt, lease.claimedAt)
  );
}

export async function markWebhookEventProcessed(lease: Lease) {
  const now = new Date();
  const [row] = await db
    .update(webhookEvent)
    .set({ status: "processed", error: null, processedAt: now, updatedAt: now })
    .where(ownsAttempt(lease))
    .returning({ id: webhookEvent.id });
  return Boolean(row);
}

export async function markWebhookEventFailed(lease: Lease) {
  await db
    .update(webhookEvent)
    .set({
      status: "failed",
      error: "Processing failed",
      updatedAt: new Date(Math.max(Date.now(), lease.claimedAt.getTime())),
    })
    .where(ownsAttempt(lease));
}
