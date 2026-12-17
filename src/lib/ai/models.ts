import { siteConfig } from "@/config/site.config";

export type ModelProvider =
  | "openai"
  | "anthropic"
  | "google"
  | "deepseek"
  | "groq"
  | "together"
  | "openrouter";

export interface ModelConfig {
  id: string;
  name: string;
  provider: ModelProvider;
  /** Upstream list price in USD per million tokens */
  pricing: { input: number; output: number };
  description?: string;
}

/**
 * Model registry. Safe to import from client components: it holds no keys and no SDK clients.
 *
 * Prices are the providers' standard rates as of December 2026. Check them before launch and
 * whenever you add a model, because token billing is derived from them.
 */
export const availableModels: ModelConfig[] = [
  {
    id: "gpt-6.3-astra",
    name: "GPT-6.3 Astra",
    provider: "openai",
    pricing: { input: 8, output: 40 },
    description: "OpenAI's most capable model",
  },
  {
    id: "gpt-6.2-sol",
    name: "GPT-6.2 Sol",
    provider: "openai",
    pricing: { input: 2, output: 10 },
    description: "Balanced reasoning and speed",
  },
  {
    id: "gpt-6.1-terra",
    name: "GPT-6.1 Terra",
    provider: "openai",
    pricing: { input: 1, output: 5 },
    description: "Everyday tasks at lower cost",
  },
  {
    id: "gpt-6-luna",
    name: "GPT-6 Luna",
    provider: "openai",
    pricing: { input: 0.1, output: 0.5 },
    description: "Fast and very affordable",
  },
  {
    id: "claude-opus-5-5",
    name: "Claude Opus 5.5",
    provider: "anthropic",
    pricing: { input: 4, output: 20 },
    description: "Complex coding, analysis and writing",
  },
  {
    id: "claude-sonnet-5-5",
    name: "Claude Sonnet 5.5",
    provider: "anthropic",
    pricing: { input: 2, output: 10 },
    description: "Speed and capability for everyday work",
  },
  {
    id: "claude-haiku-5-5",
    name: "Claude Haiku 5.5",
    provider: "anthropic",
    pricing: { input: 0.1, output: 0.5 }, // up to 100K prompt tokens, see ai.maxInputTokens
    description: "Anthropic's fastest model",
  },
  {
    id: "gemini-4-carbon",
    name: "Gemini 4 Carbon",
    provider: "google",
    pricing: { input: 4, output: 20 },
    description: "Google's most capable model",
  },
  {
    id: "gemini-4-hydrogen",
    name: "Gemini 4 Hydrogen",
    provider: "google",
    pricing: { input: 1.5, output: 7.5 },
    description: "Fast multimodal model",
  },
  {
    id: "deepseek-v4-pro",
    name: "DeepSeek V4 Pro",
    provider: "deepseek",
    pricing: { input: 1.32, output: 3.96 }, // peak rate
    description: "Strong reasoning at a low price",
  },
  {
    id: "deepseek-flash",
    name: "DeepSeek Flash",
    provider: "deepseek",
    pricing: { input: 0.3, output: 1.2 }, // peak rate
    description: "Cost-effective general model",
  },
  {
    id: "openai/gpt-oss-120b",
    name: "GPT-OSS 120B (Groq)",
    provider: "groq",
    pricing: { input: 0.33, output: 0.71 },
    description: "Open-weight model at very high speed",
  },
  {
    id: "x-ai/grok-4.7",
    name: "Grok 4.7 (OpenRouter)",
    provider: "openrouter",
    pricing: { input: 2, output: 6 },
    description: "xAI's model via OpenRouter",
  },
  {
    id: "z-ai/glm-5.4",
    name: "GLM 5.4 (OpenRouter)",
    provider: "openrouter",
    pricing: { input: 1.4, output: 4.4 },
    description: "Zhipu's model via OpenRouter",
  },
];

export function getModelConfig(modelId: string): ModelConfig | undefined {
  return availableModels.find((model) => model.id === modelId);
}

/** Models enabled in the site config, in registry order. */
export function getEnabledModels(): ModelConfig[] {
  const enabled = siteConfig.ai.enabledModels as readonly string[];
  return availableModels.filter((model) => enabled.includes(model.id));
}

export function isModelEnabled(modelId: unknown): modelId is string {
  return getEnabledModels().some((model) => model.id === modelId);
}
