import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ImageGenerator } from "@/components/ai/image-generator";
import { getBalance } from "@/lib/ai/credits";
import { auth } from "@/lib/auth";
import { isFeatureEnabled } from "@/lib/features";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("image");
  return { title: t("title") };
}

export default async function ImagePage() {
  if (!isFeatureEnabled("aiImage")) notFound();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");

  const balance = await getBalance(session.user.id);

  return (
    <div className="flex flex-col min-h-[calc(100dvh-3.5rem)] md:min-h-[calc(100dvh-4rem)]">
      <ImageGenerator initialBalance={balance} />
    </div>
  );
}
