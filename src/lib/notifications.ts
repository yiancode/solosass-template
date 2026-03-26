import { nanoid } from "nanoid";
import { db } from "@/db";
import { notification } from "@/db/schema/notifications";

type NotificationType = "payment_success" | "credit_added" | "credit_expiring" | "system";

/**
 * Create an in-app notification for a user.
 * This should be called after key events (purchase, credit grant, etc.)
 */
export async function createNotification(
  userId: string,
  type: NotificationType,
  title: string,
  body: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  try {
    await db.insert(notification).values({
      id: nanoid(),
      userId,
      type,
      title,
      body,
      metadata: metadata ?? null,
    });
  } catch (error) {
    // Non-critical: log but don't fail the parent operation
    console.error("[Notifications] Failed to create notification:", error);
  }
}
