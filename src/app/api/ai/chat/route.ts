import { streamText } from "ai";
import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { after, type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { siteConfig } from "@/config/site.config";
import { db } from "@/db";
import { aiChat, aiMessage, aiUsageLog } from "@/db/schema/ai";
import { isChatOwnedByUser } from "@/lib/ai/chat-guards";
import { type CreditHold, getBalance, holdCredits, settleCredits } from "@/lib/ai/credits";
import { calculateTokenCredits, estimateMaxCredits, estimatePromptTokens } from "@/lib/ai/metering";
import { getModelConfig, isModelEnabled } from "@/lib/ai/models";
import { getModel } from "@/lib/ai/providers";
import { auth } from "@/lib/auth";
import { rateLimitHeaders, reserveRateLimit } from "@/lib/rate-limit";

export const maxDuration = 60;

const RATE_LIMIT = { maxRequests: 20, windowSeconds: 60 };

const requestSchema = z.object({
  // Only these roles: a client must not be able to add system instructions.
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string() })).min(1),
  modelId: z.string().default(siteConfig.ai.defaultModel),
  chatId: z.string().nullish(),
});

export async function POST(request: NextRequest) {
  let releaseRateLimit = () => {};
  let hold: CreditHold | null = null;

  /** Undo everything reserved for a request that produced no answer. */
  const cancel = async (reason: string) => {
    releaseRateLimit();
    if (hold) await settleCredits(hold, 0, reason);
  };

  try {
    // 1. Authenticate
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    // 2. Validate input and model
    const parsed = requestSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }
    const { messages, modelId, chatId } = parsed.data;
    const modelConfig = getModelConfig(modelId);
    if (!modelConfig || !isModelEnabled(modelId)) {
      return NextResponse.json({ error: "Model not available" }, { status: 400 });
    }

    const { systemPrompt, maxInputTokens, maxOutputTokens } = siteConfig.ai;
    const promptEstimate = estimatePromptTokens(systemPrompt, messages);
    if (promptEstimate > maxInputTokens) {
      return NextResponse.json({ error: "Conversation is too long" }, { status: 413 });
    }

    // 3. Check chat ownership
    if (chatId) {
      const [existingChat] = await db
        .select({ id: aiChat.id, userId: aiChat.userId })
        .from(aiChat)
        .where(eq(aiChat.id, chatId));
      if (!isChatOwnedByUser(existingChat, userId)) {
        return NextResponse.json({ error: "Chat not found" }, { status: 404 });
      }
    }

    // 4. Rate limit
    const rateResult = await reserveRateLimit(`ai-chat:${userId}`, RATE_LIMIT);
    releaseRateLimit = rateResult.release;
    if (!rateResult.success) {
      return NextResponse.json(
        { error: "Too many requests. Please slow down." },
        { status: 429, headers: rateLimitHeaders(rateResult, RATE_LIMIT.maxRequests) }
      );
    }

    // 5. Hold the most this can cost; the unused part is returned once usage is known
    const creditsRequired = estimateMaxCredits(modelId, promptEstimate, maxOutputTokens);
    try {
      hold = await holdCredits(userId, creditsRequired, `AI chat: ${modelId}`);
    } catch (error) {
      releaseRateLimit();
      if (!(error instanceof Error) || !error.message.includes("Insufficient credits")) {
        throw error;
      }
      const balance = await getBalance(userId);
      return NextResponse.json(
        { error: "Insufficient credits", creditsRequired, balance },
        { status: 402 }
      );
    }
    const activeHold = hold;

    // 6. Create the chat if needed and save the user message
    const activeChatId = chatId ?? nanoid();
    if (!chatId) {
      await db.insert(aiChat).values({
        id: activeChatId,
        userId,
        title: messages[0].content.slice(0, 50) || "New Chat",
        model: modelId,
        provider: modelConfig.provider,
      });
    }
    const userMessage = messages[messages.length - 1];
    if (userMessage.role === "user") {
      await db.insert(aiMessage).values({
        id: nanoid(),
        chatId: activeChatId,
        role: "user",
        content: userMessage.content,
      });
    }

    // 7. Stream the response
    const startTime = Date.now();
    let markFinished = () => {};
    const finished = new Promise<void>((resolve) => {
      markFinished = resolve;
    });

    const result = streamText({
      model: getModel(modelId),
      system: systemPrompt,
      messages,
      maxTokens: maxOutputTokens,
      onFinish: async ({ text, usage }) => {
        try {
          // Some gateways omit usage; fall back to an estimate rather than charging the minimum.
          const promptTokens = usage.promptTokens || promptEstimate;
          const completionTokens = usage.completionTokens || estimatePromptTokens(text, []);
          const credits = calculateTokenCredits(modelId, promptTokens, completionTokens);
          const charged = await settleCredits(activeHold, credits, `AI chat unused: ${modelId}`);

          await db.insert(aiMessage).values({
            id: nanoid(),
            chatId: activeChatId,
            role: "assistant",
            content: text,
            promptTokens,
            completionTokens,
            creditsUsed: charged,
          });
          // Surface the chat at the top of the list
          await db.update(aiChat).set({ updatedAt: new Date() }).where(eq(aiChat.id, activeChatId));
          await db.insert(aiUsageLog).values({
            id: nanoid(),
            userId,
            chatId: activeChatId,
            model: modelId,
            feature: "chat",
            creditsCharged: charged,
            latencyMs: Date.now() - startTime,
          });
        } catch (error) {
          console.error("[AI Chat] Failed to settle:", error);
        } finally {
          markFinished();
        }
      },
      onError: async ({ error }) => {
        console.error("[AI Chat] Stream error:", error);
        try {
          await cancel(`AI chat failed: ${modelId}`);
        } finally {
          markFinished();
        }
      },
    });

    // Read the stream to the end even if the client disconnects, so that the hold is always
    // settled, and keep the function alive until that has happened.
    void result.consumeStream();
    after(finished);

    return result.toDataStreamResponse({ headers: { "X-Chat-Id": activeChatId } });
  } catch (error) {
    console.error("[AI Chat] Error:", error);
    await cancel("AI chat request failed").catch((cause) =>
      console.error("[AI Chat] Failed to release credits:", cause)
    );
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
