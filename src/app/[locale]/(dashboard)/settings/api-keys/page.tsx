import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ApiKeysManager } from "@/components/settings/api-keys-manager";
import { auth } from "@/lib/auth";

export const metadata: Metadata = { title: "API Keys" };

export default async function ApiKeysPage() {
  const _t = await getTranslations("apiKeys");
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:p-8">
      <ApiKeysManager />
    </div>
  );
}
