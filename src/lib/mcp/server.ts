import { z } from "zod";
import { siteConfig } from "@/config/site.config";
import { getBalance } from "@/lib/ai/credits";
import { generateMeteredText } from "@/lib/ai/generate";
import { estimateMessageCredits, estimatePromptTokens } from "@/lib/ai/metering";
import { getEnabledModels, isModelEnabled } from "@/lib/ai/models";
import { listOrganizations } from "@/lib/organizations";
import { checkRateLimit } from "@/lib/rate-limit";
import { type McpServer, type McpTool, ToolError } from "./protocol";

export interface McpContext {
  userId: string;
}

const COMPLETION_LIMIT = { maxRequests: 20, windowSeconds: 60 };

/** Define a tool from a Zod schema, which both documents and validates its arguments. */
function defineTool<Schema extends z.ZodType>(tool: {
  name: string;
  title: string;
  description: string;
  input: Schema;
  annotations: Record<string, boolean>;
  run(input: z.output<Schema>, context: McpContext): Promise<Record<string, unknown>>;
}): McpTool<McpContext> {
  const { input, run, ...definition } = tool;
  const { $schema: _, ...inputSchema } = z.toJSONSchema(input, { io: "input" });
  return {
    ...definition,
    inputSchema,
    call(args, context) {
      const parsed = input.safeParse(args);
      if (!parsed.success) {
        throw new ToolError(`Invalid arguments: ${z.prettifyError(parsed.error)}`);
      }
      return run(parsed.data, context);
    },
  };
}

const READ_ONLY = { readOnlyHint: true, openWorldHint: false };

const listModels = () =>
  getEnabledModels().map((model) => ({
    id: model.id,
    name: model.name,
    provider: model.provider,
    description: model.description,
    estimatedCreditsPerMessage: estimateMessageCredits(model.id),
  }));

export const mcpServer: McpServer<McpContext> = {
  info: { name: siteConfig.name.toLowerCase(), title: siteConfig.name, version: "1.0.0" },
  instructions:
    `Access to a ${siteConfig.name} account. generate_completion spends the user's credits; ` +
    "check get_account_credits first when a task needs many calls.",

  tools: [
    defineTool({
      name: "get_account_credits",
      title: "Get account credits",
      description: "Get the current credit balance of the authenticated user.",
      input: z.strictObject({}),
      annotations: READ_ONLY,
      run: async (_, { userId }) => ({ balance: await getBalance(userId) }),
    }),
    defineTool({
      name: "list_ai_models",
      title: "List AI models",
      description: "List the AI models available to generate_completion, with estimated prices.",
      input: z.strictObject({}),
      annotations: READ_ONLY,
      run: async () => ({ defaultModel: siteConfig.ai.defaultModel, models: listModels() }),
    }),
    defineTool({
      name: "generate_completion",
      title: "Generate a completion",
      description:
        "Generate text with an AI model. Spends the user's credits according to the tokens used.",
      input: z.strictObject({
        prompt: z.string().min(1).describe("What to send to the model"),
        model: z.string().optional().describe("Model ID from list_ai_models"),
        system: z.string().optional().describe("System instructions"),
        max_output_tokens: z.int().min(16).max(siteConfig.ai.maxOutputTokens).optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
      run: async (input, { userId }) => {
        const modelId = input.model ?? siteConfig.ai.defaultModel;
        if (!isModelEnabled(modelId)) {
          throw new ToolError(`Model not available: ${modelId}. Call list_ai_models for options.`);
        }
        const promptTokens = estimatePromptTokens(input.system ?? siteConfig.ai.systemPrompt, [
          { content: input.prompt },
        ]);
        if (promptTokens > siteConfig.ai.maxInputTokens) throw new ToolError("Prompt is too long.");

        const limit = await checkRateLimit(`mcp-completion:${userId}`, COMPLETION_LIMIT);
        if (!limit.success) {
          throw new ToolError(`Rate limit reached. Retry in ${limit.reset} seconds.`);
        }

        try {
          const result = await generateMeteredText({
            userId,
            modelId,
            prompt: input.prompt,
            system: input.system,
            maxOutputTokens: input.max_output_tokens,
            feature: "mcp",
          });
          return { model: modelId, ...result };
        } catch (error) {
          if (error instanceof Error && error.message.includes("Insufficient credits")) {
            throw new ToolError(
              "Insufficient credits. Use a cheaper model, lower max_output_tokens, or buy more at " +
                `${siteConfig.url}/settings/billing.`
            );
          }
          console.error("[MCP] Completion failed");
          throw new ToolError("Completion failed. Check your account balance before retrying.");
        }
      },
    }),
    defineTool({
      name: "list_organizations",
      title: "List workspaces",
      description: "List the workspaces the authenticated user belongs to, with their role.",
      input: z.strictObject({}),
      annotations: READ_ONLY,
      run: async (_, { userId }) => ({
        organizations: (await listOrganizations(userId)).map(({ id, name, slug, role }) => ({
          id,
          name,
          slug,
          role,
        })),
      }),
    }),
  ],

  resources: [
    {
      uri: "solosaas://account",
      name: "account",
      title: "Account",
      description: "Credit balance and workspaces of the authenticated user",
      mimeType: "application/json",
      read: async ({ userId }) => {
        const [balance, organizations] = await Promise.all([
          getBalance(userId),
          listOrganizations(userId),
        ]);
        return JSON.stringify({ balance, organizations });
      },
    },
    {
      uri: "solosaas://models",
      name: "models",
      title: "AI models",
      description: "Available AI models with estimated prices in credits",
      mimeType: "application/json",
      read: async () => JSON.stringify(listModels()),
    },
    {
      uri: "solosaas://plans",
      name: "plans",
      title: "Plans",
      description: "Subscription plans and credit packs",
      mimeType: "application/json",
      read: async () =>
        JSON.stringify({
          plans: siteConfig.plans.map(({ key, name, monthlyPrice, yearlyPrice, credits }) => ({
            key,
            name,
            monthlyPrice,
            yearlyPrice,
            creditsPerMonth: credits,
          })),
          // Every new account gets these once; there is no recurring free grant
          signupCredits: siteConfig.auth.newUserCredits,
          creditPacks: siteConfig.creditPacks.map(({ key, credits, price }) => ({
            key,
            credits,
            price,
          })),
        }),
    },
  ],
};
