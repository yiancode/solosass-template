import { asc, eq } from "drizzle-orm";
import { type NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { aiChat, aiMessage } from "@/db/schema/ai";
import { auth } from "@/lib/auth";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    // Verify chat belongs to user
    const [chat] = await db
      .select()
      .from(aiChat)
      .where(eq(aiChat.id, id));

    if (!chat || chat.userId !== session.user.id) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const messages = await db
      .select({
        id: aiMessage.id,
        role: aiMessage.role,
        content: aiMessage.content,
        createdAt: aiMessage.createdAt,
      })
      .from(aiMessage)
      .where(eq(aiMessage.chatId, id))
      .orderBy(asc(aiMessage.createdAt));

    return NextResponse.json({ chat, messages });
  } catch (error) {
    console.error("[AI Chat Detail] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    // Verify ownership before deletion
    const [chat] = await db.select().from(aiChat).where(eq(aiChat.id, id));
    if (!chat || chat.userId !== session.user.id) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    await db.delete(aiChat).where(eq(aiChat.id, id));

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[AI Chat Delete] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
