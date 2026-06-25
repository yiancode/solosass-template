import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { webhookEvent } from "@/db/schema/webhooks";

type WebhookProvider = "stripe" | "creem";

const PROCESSING_RETRY_MS = 15 * 60 * 1000;

function eventRowId(provider: WebhookProvider, eventId: string) {
  const digest = createHash("sha256").update(eventId).digest("hex");
  return `${provider}:${digest}`;
}

export function resolveCreemEventId(
  event: { id?: unknown; type: string; data?: Record<string, unknown> },
  rawBody: string
): string {
  const data = event.data ?? {};
  const stableId =
    event.id ??
    data.event_id ??
    data.id ??
    data.checkout_id ??
    data.order_id ??
    data.subscription_id ??
    data.payment_id ??
    createHash("sha256").update(rawBody).digest("hex");

  return `${event.type}:${String(stableId)}`;
}

export async function startWebhookEvent(
  provider: WebhookProvider,
  eventId: string,
  eventType: string
): Promise<{ id: string; shouldProcess: boolean }> {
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

  if (inserted) {
    return { id, shouldProcess: true };
  }

  const [existing] = await db.select().from(webhookEvent).where(eq(webhookEvent.id, id)).limit(1);
  if (!existing) {
    return { id, shouldProcess: false };
  }

  if (existing.status === "processed") {
    return { id, shouldProcess: false };
  }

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
    return { id, shouldProcess: true };
  }

  return { id, shouldProcess: false };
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
