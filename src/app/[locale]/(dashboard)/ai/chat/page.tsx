import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ChatInterface } from "@/components/ai/chat-interface";
import { getBalance } from "@/lib/ai/credits";
import { auth } from "@/lib/auth";
import { isFeatureEnabled } from "@/lib/features";

export const metadata: Metadata = { title: "AI Chat" };

interface ChatPageProps {
  searchParams: Promise<{ id?: string }>;
}

export default async function ChatPage({ searchParams }: ChatPageProps) {
  if (!isFeatureEnabled("aiChat")) notFound();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");

  const { id } = await searchParams;
  const balance = await getBalance(session.user.id);

  return <ChatInterface initialBalance={balance} initialChatId={id ?? null} />;
}
