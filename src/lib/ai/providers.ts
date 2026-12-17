import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";
import { getModelConfig, type ModelProvider } from "./models";
import {
  adaptOpenAiChat,
  adaptOpenAiImage,
  dropTemperature,
  geminiFetch,
  transformBody,
} from "./provider-fetch";

/**
 * Server-side model clients. Client components must import from `./models` instead.
 */

const withoutTemperature = transformBody(dropTemperature);

// "strict" makes the SDK request token usage for streams, which billing depends on.
const openai = createOpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  compatibility: "strict",
  fetch: transformBody(adaptOpenAiChat),
});

const openaiImages = createOpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  fetch: transformBody(adaptOpenAiImage),
});

const anthropic = createAnthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
  fetch: withoutTemperature,
});

const google = createGoogleGenerativeAI({
  apiKey: process.env.GOOGLE_AI_API_KEY,
  fetch: geminiFetch,
});

const groq = createGroq({
  apiKey: process.env.GROQ_API_KEY,
  fetch: withoutTemperature,
});

/** Any API that speaks OpenAI's chat completions protocol. */
function openAiCompatible(name: string, baseURL: string, apiKey: string | undefined) {
  return createOpenAI({
    name,
    baseURL,
    apiKey,
    compatibility: "strict",
    fetch: withoutTemperature,
  });
}

const deepseek = openAiCompatible(
  "deepseek",
  "https://api.deepseek.com/v1",
  process.env.DEEPSEEK_API_KEY
);
const together = openAiCompatible(
  "together",
  "https://api.together.xyz/v1",
  process.env.TOGETHER_AI_API_KEY
);
const openrouter = openAiCompatible(
  "openrouter",
  "https://openrouter.ai/api/v1",
  process.env.OPENROUTER_API_KEY
);

const clients: Record<ModelProvider, (modelId: string) => LanguageModel> = {
  openai,
  anthropic,
  google,
  groq,
  deepseek,
  together,
  openrouter,
};

/**
 * Get the AI SDK model instance for a given model ID.
 */
export function getModel(modelId: string): LanguageModel {
  const config = getModelConfig(modelId);
  if (!config) throw new Error(`Unknown model: ${modelId}`);
  return clients[config.provider](modelId);
}

export function getImageModel(modelId: string) {
  return openaiImages.image(modelId);
}
