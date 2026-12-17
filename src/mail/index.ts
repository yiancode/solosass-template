import { Resend } from "resend";
import { siteConfig } from "@/config/site.config";
import { INVITE_EXPIRY_DAYS } from "@/lib/organizations/policy";
import { OrganizationInviteTemplate } from "./templates/organization-invite";
import { PurchaseSuccessEmailTemplate } from "./templates/purchase-success";
import { ResetPasswordTemplate } from "./templates/reset-password";
import { SubscriptionCancelledEmailTemplate } from "./templates/subscription-cancelled";
import { VerifyEmailTemplate } from "./templates/verify-email";
import { WelcomeEmailTemplate } from "./templates/welcome";

function getResend() {
  return new Resend(process.env.RESEND_API_KEY);
}

function getFrom() {
  return (
    process.env.RESEND_FROM ||
    process.env.RESEND_FROM_EMAIL ||
    `${siteConfig.name} <noreply@${new URL(siteConfig.url).hostname}>`
  );
}

export async function sendVerificationEmail(
  email: string,
  name: string,
  url: string
): Promise<void> {
  if (!process.env.RESEND_API_KEY) {
    console.log("[Mail] RESEND_API_KEY not set, skipping email to", email);
    console.log("[Mail] Verification URL:", url);
    return;
  }

  const { error } = await getResend().emails.send({
    from: getFrom(),
    to: email,
    subject: `Verify your email – ${siteConfig.name}`,
    react: VerifyEmailTemplate({ name, url, siteName: siteConfig.name }),
  });

  if (error) {
    console.error("[Mail] Failed to send verification email:", error);
    throw new Error("Failed to send verification email");
  }
}

export async function sendResetPasswordEmail(
  email: string,
  name: string,
  url: string
): Promise<void> {
  if (!process.env.RESEND_API_KEY) {
    console.log("[Mail] RESEND_API_KEY not set, skipping email to", email);
    console.log("[Mail] Reset URL:", url);
    return;
  }

  const { error } = await getResend().emails.send({
    from: getFrom(),
    to: email,
    subject: `Reset your password – ${siteConfig.name}`,
    react: ResetPasswordTemplate({ name, url, siteName: siteConfig.name }),
  });

  if (error) {
    console.error("[Mail] Failed to send reset password email:", error);
    throw new Error("Failed to send reset password email");
  }
}

export async function sendWelcomeEmail(
  email: string,
  name: string,
  credits: number
): Promise<void> {
  if (!process.env.RESEND_API_KEY) {
    console.log("[Mail] RESEND_API_KEY not set, skipping welcome email to", email);
    return;
  }

  const { error } = await getResend().emails.send({
    from: getFrom(),
    to: email,
    subject: `Welcome to ${siteConfig.name}! 🎉`,
    react: WelcomeEmailTemplate({
      name,
      siteName: siteConfig.name,
      siteUrl: siteConfig.url,
      credits,
    }),
  });

  if (error) {
    console.error("[Mail] Failed to send welcome email:", error);
    // Non-fatal: don't throw, just log
  }
}

export async function sendPurchaseSuccessEmail(
  email: string,
  name: string,
  planName: string,
  credits: number,
  amount: string,
  interval: "monthly" | "yearly" | "one-time" = "one-time"
): Promise<void> {
  if (!process.env.RESEND_API_KEY) {
    console.log("[Mail] RESEND_API_KEY not set, skipping purchase email to", email);
    return;
  }

  const { error } = await getResend().emails.send({
    from: getFrom(),
    to: email,
    subject: `Payment confirmed – ${siteConfig.name}`,
    react: PurchaseSuccessEmailTemplate({
      name,
      siteName: siteConfig.name,
      siteUrl: siteConfig.url,
      planName,
      credits,
      amount,
      interval,
    }),
  });

  if (error) {
    console.error("[Mail] Failed to send purchase success email:", error);
    // Non-fatal
  }
}

export async function sendSubscriptionCancelledEmail(
  email: string,
  name: string,
  planName: string,
  accessUntil: Date
): Promise<void> {
  if (!process.env.RESEND_API_KEY) {
    console.log("[Mail] RESEND_API_KEY not set, skipping cancellation email to", email);
    return;
  }

  const accessUntilStr = accessUntil.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const { error } = await getResend().emails.send({
    from: getFrom(),
    to: email,
    subject: `Your ${siteConfig.name} subscription has been cancelled`,
    react: SubscriptionCancelledEmailTemplate({
      name,
      siteName: siteConfig.name,
      siteUrl: siteConfig.url,
      planName,
      accessUntil: accessUntilStr,
    }),
  });

  if (error) {
    console.error("[Mail] Failed to send subscription cancelled email:", error);
    // Non-fatal
  }
}

export async function sendOrganizationInviteEmail(
  email: string,
  inviterName: string,
  organizationName: string,
  url: string
): Promise<void> {
  if (!process.env.RESEND_API_KEY) {
    console.log("[Mail] RESEND_API_KEY not set, skipping workspace invite email to", email);
    return;
  }

  const { error } = await getResend().emails.send({
    from: getFrom(),
    to: email,
    subject: `Join ${organizationName} on ${siteConfig.name}`,
    react: OrganizationInviteTemplate({
      inviterName,
      organizationName,
      url,
      siteName: siteConfig.name,
      expiresInDays: INVITE_EXPIRY_DAYS,
    }),
  });

  if (error) {
    console.error("[Mail] Failed to send workspace invite email:", error);
    // Non-fatal: the inviter can share the link directly
  }
}
