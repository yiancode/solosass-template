import { desc, eq } from "drizzle-orm";
import { type NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { aiChat } from "@/db/schema/ai";
import { auth } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const chats = await db
      .select({
        id: aiChat.id,
        title: aiChat.title,
        model: aiChat.model,
        createdAt: aiChat.createdAt,
        updatedAt: aiChat.updatedAt,
      })
      .from(aiChat)
      .where(eq(aiChat.userId, session.user.id))
      .orderBy(desc(aiChat.updatedAt))
      .limit(30);

    return NextResponse.json({ chats });
  } catch (error) {
    console.error("[AI Chats] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
