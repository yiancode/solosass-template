import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { WebhookLogViewer } from "@/components/admin/webhook-log-viewer";
import { auth } from "@/lib/auth";

export const metadata: Metadata = { title: "Webhook Logs" };

export default async function AdminWebhooksPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.role !== "admin") redirect("/");

  return (
    <div className="p-6 max-w-5xl">
      <WebhookLogViewer />
    </div>
  );
}
