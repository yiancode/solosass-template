import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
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
export type WebhookEventState = "started" | "in_progress" | "done";

export async function startWebhookEvent(
  provider: PaymentProviderName,
  eventId: string,
  eventType: string
): Promise<{ id: string; state: WebhookEventState }> {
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
    .onConflictDoNothing()
    .returning({ id: webhookEvent.id });

  if (inserted) return { id, state: "started" };

  const [existing] = await db.select().from(webhookEvent).where(eq(webhookEvent.id, id)).limit(1);
  if (!existing) return { id, state: "in_progress" };
  if (existing.status === "processed") return { id, state: "done" };

  const staleProcessing =
    existing.status === "processing" &&
    existing.updatedAt.getTime() < Date.now() - PROCESSING_RETRY_MS;
  if (existing.status === "failed" || staleProcessing) {
    await db
      .update(webhookEvent)
      .set({
        status: "processing",
        eventType,
        error: null,
        updatedAt: now,
      })
      .where(eq(webhookEvent.id, id));
    return { id, state: "started" };
  }

  return { id, state: "in_progress" };
}

export async function markWebhookEventProcessed(id: string): Promise<void> {
  const now = new Date();
  await db
    .update(webhookEvent)
    .set({
      status: "processed",
      error: null,
      processedAt: now,
      updatedAt: now,
    })
    .where(eq(webhookEvent.id, id));
}

export async function markWebhookEventFailed(id: string, error: unknown): Promise<void> {
  await db
    .update(webhookEvent)
    .set({
      status: "failed",
      error: error instanceof Error ? error.message : String(error),
      updatedAt: new Date(),
    })
    .where(eq(webhookEvent.id, id));
}
