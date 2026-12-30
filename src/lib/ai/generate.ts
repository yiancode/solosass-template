import { generateText } from "ai";
import { nanoid } from "nanoid";
import { siteConfig } from "@/config/site.config";
import { db } from "@/db";
import { aiUsageLog } from "@/db/schema/ai";
import { usableCompletion } from "./chat-guards";
import { holdCredits, settleCredits } from "./credits";
import { calculateTokenCredits, estimateMaxCredits, estimatePromptTokens } from "./metering";
import { getModel } from "./providers";

/**
 * Generate text in one go and charge the user for the tokens used.
 *
 * @throws Error if the user cannot cover the most this request can cost
 */
export async function generateMeteredText(params: {
  userId: string;
  modelId: string;
  prompt: string;
  system?: string;
  maxOutputTokens?: number;
  feature: "chat" | "mcp";
}) {
  const { userId, modelId, prompt, feature } = params;
  const system = params.system ?? siteConfig.ai.systemPrompt;
  const maxTokens = Math.min(
    params.maxOutputTokens ?? siteConfig.ai.maxOutputTokens,
    siteConfig.ai.maxOutputTokens
  );
  const promptEstimate = estimatePromptTokens(system, [{ content: prompt }]);

  const hold = await holdCredits(
    userId,
    estimateMaxCredits(modelId, promptEstimate, maxTokens),
    `AI ${feature}: ${modelId}`
  );

  const startTime = Date.now();
  let result: Awaited<ReturnType<typeof generateText>>;
  try {
    result = await generateText({ model: getModel(modelId), system, prompt, maxTokens });
    if (!usableCompletion(result.text, result.finishReason))
      throw new Error("No usable completion");
  } catch (error) {
    await settleCredits(hold, 0, `AI ${feature} failed: ${modelId}`);
    throw error;
  }

  const promptTokens = result.usage.promptTokens || promptEstimate;
  const completionTokens = result.usage.completionTokens || estimatePromptTokens(result.text, []);
  const creditsUsed = await settleCredits(
    hold,
    calculateTokenCredits(modelId, promptTokens, completionTokens),
    `AI ${feature} unused: ${modelId}`
  );

  await db
    .insert(aiUsageLog)
    .values({
      id: nanoid(),
      userId,
      model: modelId,
      feature,
      creditsCharged: creditsUsed,
      latencyMs: Date.now() - startTime,
    })
    .catch((error) => console.error("[AI] Failed to log usage:", error));

  return { text: result.text, promptTokens, completionTokens, creditsUsed };
}
