import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ImageGenerator } from "@/components/ai/image-generator";
import { getBalance } from "@/lib/ai/credits";
import { auth } from "@/lib/auth";
import { isFeatureEnabled } from "@/lib/features";

export const metadata: Metadata = { title: "AI Image Generation" };

export default async function ImagePage() {
  if (!isFeatureEnabled("aiImage")) notFound();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");

  const balance = await getBalance(session.user.id);

  return (
    <div className="flex flex-col min-h-[calc(100dvh-3.5rem)] md:min-h-dvh">
      <ImageGenerator initialBalance={balance} />
    </div>
  );
}
