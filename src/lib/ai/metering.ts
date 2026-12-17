import { siteConfig } from "@/config/site.config";
import { getModelConfig } from "./models";

export interface MeteringConfig {
  /** What one credit is worth, in USD. Use your cheapest credit pack to never sell at a loss. */
  creditValueUsd: number;
  /** Multiplier on the provider's price */
  markup: number;
  /** Floor for any successful request */
  minCreditsPerRequest: number;
}

/**
 * Credits owed for a completed request, weighted by the model's input and output price.
 *
 * Models listed in `ai.creditsPerMessage` keep their flat price, as in earlier versions.
 */
export function calculateTokenCredits(
  modelId: string,
  promptTokens: number,
  completionTokens: number,
  config: MeteringConfig = siteConfig.ai.metering
): number {
  const flat = siteConfig.ai.creditsPerMessage[modelId];
  if (flat !== undefined) return flat;

  const model = getModelConfig(modelId);
  if (!model) throw new Error(`Unknown model: ${modelId}`);

  const tokens = (value: number) => (Number.isFinite(value) ? Math.max(0, value) : 0);
  const costUsd =
    (tokens(promptTokens) * model.pricing.input + tokens(completionTokens) * model.pricing.output) /
    1_000_000;
  // Rounding first absorbs float noise, which would otherwise push exact amounts up a credit.
  const credits = Math.ceil(Number(((costUsd * config.markup) / config.creditValueUsd).toFixed(6)));
  return Math.max(config.minCreditsPerRequest, credits);
}

/**
 * Rough token count for text, erring high. Latin text averages about four characters per token;
 * CJK and other scripts are closer to one token per character.
 */
export function estimateTokens(text: string): number {
  let ascii = 0;
  let other = 0;
  for (const char of text) {
    if (char.charCodeAt(0) < 128) ascii++;
    else other++;
  }
  return Math.ceil(ascii / 3.5 + other * 1.2);
}

const TOKENS_PER_MESSAGE = 8;

export function estimatePromptTokens(system: string | undefined, messages: { content: string }[]) {
  return messages.reduce(
    (total, message) => total + estimateTokens(message.content) + TOKENS_PER_MESSAGE,
    estimateTokens(system ?? "")
  );
}

/** Most a request can cost: the amount to hold before calling the model. */
export function estimateMaxCredits(
  modelId: string,
  promptTokens: number,
  maxOutputTokens: number
): number {
  return calculateTokenCredits(modelId, promptTokens, maxOutputTokens);
}

/** Typical cost of one chat turn, for display only. */
export function estimateMessageCredits(modelId: string): number {
  return calculateTokenCredits(modelId, 1000, 500);
}
