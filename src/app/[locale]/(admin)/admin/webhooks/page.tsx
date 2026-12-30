import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { WebhookLogViewer } from "@/components/admin/webhook-log-viewer";
import { auth } from "@/lib/auth";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("webhookLogs");
  return { title: t("title") };
}

export default async function AdminWebhooksPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.role !== "admin") redirect("/");

  return (
    <div className="workspace-page">
      <WebhookLogViewer />
    </div>
  );
}
