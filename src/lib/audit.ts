import { nanoid } from "nanoid";
import { after } from "next/server";
import { db } from "@/db";
import { auditLog } from "@/db/schema/audit";
import { getClientIp } from "@/lib/security/request";

export type AuditAction =
  | "auth.user_created"
  | "auth.session_created"
  | "auth.user_deleted"
  | "admin.user_updated"
  | "admin.credits_granted"
  | "admin.coupon_created"
  | "admin.coupon_deleted"
  | "api_key.created"
  | "api_key.revoked"
  | "billing.checkout_started"
  | "billing.credits_purchased"
  | "billing.subscription_synced"
  | "billing.refund_processed"
  | "billing.dispute_created"
  | "billing.pro_pass_purchased"
  | "credits.subscription_grant"
  | "credits.coupon_redeemed"
  | "credits.referral_bonus"
  | "org.created"
  | "org.invite_created"
  | "org.invite_revoked"
  | "org.invite_accepted"
  | "org.member_role_changed"
  | "org.member_removed";

export interface AuditEvent {
  action: AuditAction;
  /** User who performed the action; omit for webhooks and cron jobs */
  actorId?: string | null;
  organizationId?: string | null;
  targetType?: string;
  targetId?: string;
  /** Never put secrets, tokens or message content in here */
  metadata?: Record<string, unknown>;
  /** Incoming request headers, used to capture the client IP */
  headers?: Headers;
}

/**
 * Record an audit event without delaying or failing the calling operation.
 *
 * Inside a request the write is scheduled with `after()`, which keeps serverless instances alive
 * until it finishes. Outside one (scripts, tests) it runs right away.
 */
export function recordAuditEvent(event: AuditEvent): void {
  const { headers, ...fields } = event;
  // Headers must be read now; the request may be gone by the time the write runs.
  const ipAddress = headers ? getClientIp(headers) : null;

  const write = async () => {
    try {
      await db.insert(auditLog).values({ id: nanoid(), ...fields, ipAddress });
    } catch (error) {
      console.error(`[Audit] Failed to record ${event.action}:`, error);
    }
  };

  try {
    after(write);
  } catch {
    void write();
  }
}
