import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ApiKeysManager } from "@/components/settings/api-keys-manager";
import { auth } from "@/lib/auth";

export const metadata: Metadata = { title: "API Keys" };

export default async function ApiKeysPage() {
  const t = await getTranslations("apiKeys");
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");

  return (
    <div className="p-6 max-w-2xl">
      <ApiKeysManager />
    </div>
  );
}
