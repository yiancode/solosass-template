import { streamText } from "ai";
import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { after, type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { siteConfig } from "@/config/site.config";
import { db } from "@/db";
import { aiChat, aiMessage, aiUsageLog } from "@/db/schema/ai";
import { isChatOwnedByUser, oncePerStream, usableCompletion } from "@/lib/ai/chat-guards";
import {
  type CreditHold,
  getBalance,
  holdCredits,
  settleCredits,
  settleCreditsInTransaction,
} from "@/lib/ai/credits";
import { calculateTokenCredits, estimateMaxCredits, estimatePromptTokens } from "@/lib/ai/metering";
import { getModelConfig, isModelEnabled } from "@/lib/ai/models";
import { getModel } from "@/lib/ai/providers";
import { auth } from "@/lib/auth";
import { isFeatureEnabled } from "@/lib/features";
import { rateLimitHeaders, reserveRateLimit } from "@/lib/rate-limit";

export const maxDuration = 60;

const RATE_LIMIT = { maxRequests: 20, windowSeconds: 60 };

const requestSchema = z.object({
  // Only these roles: a client must not be able to add system instructions.
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string() })).min(1),
  modelId: z.string().default(siteConfig.ai.defaultModel),
  chatId: z.string().min(1).max(128).nullish(),
});

export async function POST(request: NextRequest) {
  if (!isFeatureEnabled("aiChat")) {
    return NextResponse.json({ error: "AI chat is disabled" }, { status: 404 });
  }
  let releaseRateLimit = () => {};
  let hold: CreditHold | null = null;

  const finalize = oncePerStream();
  /** Undo everything reserved for a request that produced no answer. */
  const release = async (reason: string) => {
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
    const latest = messages[messages.length - 1];
    if (latest.role !== "user" || !latest.content.trim())
      return NextResponse.json({ error: "Missing user message" }, { status: 400 });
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
    await db.transaction(async (tx) => {
      if (!chatId)
        await tx.insert(aiChat).values({
          id: activeChatId,
          userId,
          title: latest.content.trim().slice(0, 50),
          model: modelId,
          provider: modelConfig.provider,
        });
      await tx
        .insert(aiMessage)
        .values({ id: nanoid(), chatId: activeChatId, role: "user", content: latest.content });
    });

    const startTime = Date.now();
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(50_000)]);
    const cancel = () => finalize(() => release(`AI chat incomplete: ${modelId}`));

    const result = streamText({
      model: getModel(modelId),
      system: systemPrompt,
      messages,
      maxTokens: maxOutputTokens,
      abortSignal: signal,
      onFinish: ({ text, usage, finishReason }) => {
        if (signal.aborted || !usableCompletion(text, finishReason)) return cancel();
        return finalize(async () => {
          // Some gateways omit usage; fall back to an estimate rather than charging the minimum.
          const promptTokens = usage.promptTokens || promptEstimate;
          const completionTokens = usage.completionTokens || estimatePromptTokens(text, []);
          const credits = calculateTokenCredits(modelId, promptTokens, completionTokens);
          try {
            await db.transaction(async (tx) => {
              const charged = await settleCreditsInTransaction(
                tx,
                activeHold,
                credits,
                `AI chat adjustment: ${modelId}`
              );
              await tx.insert(aiMessage).values({
                id: nanoid(),
                chatId: activeChatId,
                role: "assistant",
                content: text,
                promptTokens,
                completionTokens,
                creditsUsed: charged,
              });
              // Surface the chat at the top of the list
              await tx
                .update(aiChat)
                .set({ updatedAt: new Date() })
                .where(eq(aiChat.id, activeChatId));
              await tx.insert(aiUsageLog).values({
                id: nanoid(),
                userId,
                chatId: activeChatId,
                model: modelId,
                feature: "chat",
                creditsCharged: charged,
                latencyMs: Date.now() - startTime,
              });
            });
          } catch {
            // The transaction rolled back. If its acknowledgement was lost, a
            // second settlement still returns the committed charge.
            console.error("[AI Chat] Could not persist reply", activeHold.id);
            await release("AI chat could not be saved");
          }
        });
      },
      onError: cancel,
    });

    // Drain the accounting branch even on disconnect. A stream that ends without
    // a terminal callback releases its hold. A completed one returns the same promise.
    after(
      result
        .consumeStream()
        .then(cancel, cancel)
        .catch(() => {
          console.error("[AI Chat] Finalization failed", activeHold.id);
        })
    );

    return result.toDataStreamResponse({ headers: { "X-Chat-Id": activeChatId } });
  } catch {
    console.error("[AI Chat] Request failed", hold?.id);
    await finalize(() => release("AI chat request failed")).catch(() =>
      console.error("[AI Chat] Finalization failed", hold?.id)
    );
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
