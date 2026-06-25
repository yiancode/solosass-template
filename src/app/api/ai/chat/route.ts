import { streamText } from "ai";
import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { type NextRequest, NextResponse } from "next/server";
import { siteConfig } from "@/config/site.config";
import { db } from "@/db";
import { aiChat, aiMessage, aiUsageLog } from "@/db/schema/ai";
import { isChatOwnedByUser } from "@/lib/ai/chat-guards";
import { deductCredits, getBalance, refundCredits } from "@/lib/ai/credits";
import { getEnabledModels, getModel, getModelCredits } from "@/lib/ai/providers";
import { auth } from "@/lib/auth";
import { rateLimitHeaders, reserveRateLimit } from "@/lib/rate-limit";

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const requestId = nanoid();
  let releaseRateLimit = () => {};
  let creditsReserved = false;
  let userId: string | null = null;
  let creditsRequired = 0;
  let refundReferenceId: string | null = null;

  const refundReservation = async (reason: string) => {
    if (!creditsReserved || !userId || creditsRequired <= 0 || !refundReferenceId) return;
    creditsReserved = false;
    await refundCredits(userId, creditsRequired, reason, refundReferenceId);
  };

  try {
    // 1. Authenticate
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const authenticatedUserId = session.user.id;
    userId = authenticatedUserId;
    const body = await request.json();
    const { messages, modelId = siteConfig.ai.defaultModel, chatId } = body;

    // 2. Validate model
    const enabledModels = getEnabledModels();
    if (!enabledModels.find((m) => m.id === modelId)) {
      return NextResponse.json({ error: "Model not available" }, { status: 400 });
    }

    // 3. Check credits
    creditsRequired = getModelCredits(modelId);

    // 4. Get or create chat
    let activeChatId = chatId;
    if (activeChatId) {
      const [existingChat] = await db
        .select({ id: aiChat.id, userId: aiChat.userId })
        .from(aiChat)
        .where(eq(aiChat.id, activeChatId));
      if (!isChatOwnedByUser(existingChat, authenticatedUserId)) {
        return NextResponse.json({ error: "Chat not found" }, { status: 404 });
      }
    }

    // 4.5 Rate limit active and in-flight requests.
    const rateResult = await reserveRateLimit(`ai-chat:${authenticatedUserId}`, {
      maxRequests: 20,
      windowSeconds: 60,
    });
    releaseRateLimit = rateResult.release;
    if (!rateResult.success) {
      return NextResponse.json(
        { error: "Too many requests. Please slow down." },
        { status: 429, headers: rateLimitHeaders(rateResult, 20) }
      );
    }

    // 4.6 Reserve credits before making the model call.
    try {
      await deductCredits(authenticatedUserId, creditsRequired, `AI chat reserved: ${modelId}`);
      creditsReserved = true;
      refundReferenceId = `ai-chat-refund:${authenticatedUserId}:${requestId}`;
    } catch (error) {
      releaseRateLimit();
      if (!(error instanceof Error) || !error.message.includes("Insufficient credits")) {
        throw error;
      }
      const balance = await getBalance(authenticatedUserId);
      return NextResponse.json(
        { error: "Insufficient credits", creditsRequired, balance },
        { status: 402 }
      );
    }

    if (!activeChatId) {
      const modelConfig = enabledModels.find((m) => m.id === modelId);
      if (!modelConfig) {
        return NextResponse.json({ error: "Model not available" }, { status: 400 });
      }
      const [newChat] = await db
        .insert(aiChat)
        .values({
          id: nanoid(),
          userId: authenticatedUserId,
          title: messages[0]?.content?.slice(0, 50) || "New Chat",
          model: modelId,
          provider: modelConfig.provider,
        })
        .returning();
      activeChatId = newChat.id;
    }

    // 5. Save user message
    const userMessage = messages[messages.length - 1];
    if (userMessage?.role === "user") {
      await db.insert(aiMessage).values({
        id: nanoid(),
        chatId: activeChatId,
        role: "user",
        content: userMessage.content,
      });
    }

    // 6. Stream AI response
    const startTime = Date.now();
    const model = getModel(modelId);

    const result = streamText({
      model,
      system: siteConfig.ai.systemPrompt,
      messages,
      onFinish: async ({ text, usage }) => {
        try {
          const latencyMs = Date.now() - startTime;

          // Save assistant message
          await db.insert(aiMessage).values({
            id: nanoid(),
            chatId: activeChatId,
            role: "assistant",
            content: text,
            promptTokens: usage?.promptTokens || 0,
            completionTokens: usage?.completionTokens || 0,
            creditsUsed: creditsRequired,
          });

          // Update chat updatedAt so it surfaces at top of list
          await db.update(aiChat).set({ updatedAt: new Date() }).where(eq(aiChat.id, activeChatId));

          // Log usage
          await db.insert(aiUsageLog).values({
            id: nanoid(),
            userId: authenticatedUserId,
            chatId: activeChatId,
            model: modelId,
            feature: "chat",
            creditsCharged: creditsRequired,
            latencyMs,
          });
        } finally {
          releaseRateLimit();
        }
      },
      onError: async () => {
        try {
          await refundReservation(`Refund for failed AI chat: ${modelId}`);
        } finally {
          releaseRateLimit();
        }
      },
    });

    return result.toDataStreamResponse({
      headers: {
        "X-Chat-Id": activeChatId,
        "X-Credits-Used": creditsRequired.toString(),
      },
    });
  } catch (error) {
    console.error("[AI Chat] Error:", error);
    releaseRateLimit();
    await refundReservation("Refund for failed AI chat request");
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
