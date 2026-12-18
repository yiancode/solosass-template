import type { Locale } from "@/lib/seo";

/**
 * Programmatic SEO pages.
 *
 * Each entry becomes `/use-cases/<slug>` in every locale and is added to the sitemap and
 * llms.txt. Write something a visitor could not find on your other pages: search engines demote
 * sites that publish many near-identical ones.
 */

interface UseCaseContent {
  title: string;
  /** Meta description, about 150 characters */
  description: string;
  intro: string;
  benefits: { title: string; description: string }[];
  steps: string[];
  faq: { question: string; answer: string }[];
}

export interface UseCase {
  slug: string;
  published: boolean;
  content: Record<Locale, UseCaseContent>;
}

export const useCases: UseCase[] = [
  {
    slug: "ai-chatbot",
    published: true,
    content: {
      en: {
        title: "Build an AI chatbot SaaS",
        description:
          "Launch a paid AI chatbot with streaming answers, saved conversations, several model providers and token-based billing already working.",
        intro:
          "A chatbot demo takes an afternoon. Charging for one takes much longer: you need accounts, history, usage limits and billing that tracks what each answer costs you. This template starts with those parts done.",
        benefits: [
          {
            title: "Switch models without rewriting",
            description:
              "OpenAI, Anthropic, Google, DeepSeek, Groq and OpenRouter share one registry. Adding a model is one entry with its price.",
          },
          {
            title: "Never sell below cost",
            description:
              "Credits are charged by input and output tokens with your own markup, so a long answer costs the customer more than a short one.",
          },
          {
            title: "Conversations are saved",
            description: "Every chat is stored with its model and token usage, ready to resume.",
          },
        ],
        steps: [
          "Clone the repository and add a database URL and one AI provider key.",
          "Choose your models and system prompt in site.config.ts.",
          "Connect a payment gateway and set your credit packs.",
          "Deploy to Vercel, Docker or Cloudflare Workers.",
        ],
        faq: [
          {
            question: "What happens when a user runs out of credits?",
            answer:
              "The API holds the maximum cost of a request before calling the model. If the balance does not cover it, the request is refused and nothing is spent.",
          },
          {
            question: "Can I offer a free tier?",
            answer:
              "Yes. Every new account receives a configurable number of credits once at sign-up, which work with every enabled model.",
          },
        ],
      },
      zh: {
        title: "搭建 AI 聊天机器人 SaaS",
        description:
          "快速上线可收费的 AI 聊天机器人：流式回答、会话保存、多模型供应商和按 Token 计费均已就绪。",
        intro:
          "做一个聊天机器人演示只需要一个下午，但要收费就复杂得多：账号、历史记录、用量限制，以及能跟踪每次回答成本的计费。这个模板已经把这些部分做好了。",
        benefits: [
          {
            title: "切换模型无需重写",
            description:
              "OpenAI、Anthropic、Google、DeepSeek、Groq 和 OpenRouter 共用一个注册表，新增模型只需添加一条带价格的记录。",
          },
          {
            title: "不会亏本销售",
            description:
              "积分按输入和输出 Token 加上你设定的加价计算，长回答自然比短回答收费更高。",
          },
          {
            title: "会话自动保存",
            description: "每个会话都会连同模型和 Token 用量一起保存，随时可以继续。",
          },
        ],
        steps: [
          "克隆仓库，填写数据库地址和一个 AI 供应商密钥。",
          "在 site.config.ts 中选择模型并设置系统提示词。",
          "接入支付渠道并设置积分包。",
          "部署到 Vercel、Docker 或 Cloudflare Workers。",
        ],
        faq: [
          {
            question: "用户积分用完了会怎样？",
            answer:
              "API 在调用模型前会先冻结本次请求的最高费用。余额不足时请求会被拒绝，不会产生任何消耗。",
          },
          {
            question: "可以提供免费额度吗？",
            answer:
              "可以。每个新账号在注册时会一次性获得可配置数量的积分，所有已启用的模型都能使用。",
          },
        ],
      },
    },
  },
  {
    slug: "ai-image-generator",
    published: true,
    content: {
      en: {
        title: "Build an AI image generator",
        description:
          "Sell AI image generation with credit packs, per-user rate limits and automatic refunds when a generation fails.",
        intro:
          "Image generation is expensive per request, which makes abuse and failed generations costly. This template charges before generating, limits how fast each user can go, and returns the credits when the provider fails.",
        benefits: [
          {
            title: "Credits are taken first",
            description:
              "The price of an image is deducted before the provider is called, so concurrent requests cannot overspend a balance.",
          },
          {
            title: "Failures cost nothing",
            description: "If generation fails, the credits go back to the batch they came from.",
          },
          {
            title: "One-time credit packs",
            description:
              "Occasional users can buy a pack instead of subscribing, through Stripe, Creem, Polar or Dodo Payments.",
          },
        ],
        steps: [
          "Add your OpenAI key and pick the image model and quality in site.config.ts.",
          "Set the credits per image so they cover your provider cost.",
          "Create the credit pack products at your payment gateway.",
          "Connect Cloudflare R2 if you want to store the results.",
        ],
        faq: [
          {
            question: "Which sizes are supported?",
            answer: "Square (1024 × 1024), landscape (1536 × 1024) and portrait (1024 × 1536).",
          },
          {
            question: "Are generated images stored?",
            answer:
              "Not by default: images are returned to the browser. The template includes Cloudflare R2 uploads that you can use to save them.",
          },
        ],
      },
      zh: {
        title: "搭建 AI 图片生成工具",
        description: "通过积分包销售 AI 图片生成服务，自带用户限流，生成失败自动退还积分。",
        intro:
          "图片生成的单次成本很高，滥用和生成失败都会带来损失。这个模板会先扣费再生成，限制每个用户的请求速度，并在供应商出错时退还积分。",
        benefits: [
          {
            title: "先扣积分",
            description: "调用供应商之前就扣除图片费用，并发请求无法透支余额。",
          },
          {
            title: "失败不收费",
            description: "生成失败时，积分会退回到原来的批次。",
          },
          {
            title: "一次性积分包",
            description:
              "偶尔使用的用户无需订阅，可以通过 Stripe、Creem、Polar 或 Dodo Payments 购买积分包。",
          },
        ],
        steps: [
          "填写 OpenAI 密钥，在 site.config.ts 中选择图片模型和质量。",
          "设置每张图片的积分价格，确保能覆盖供应商成本。",
          "在支付渠道创建积分包商品。",
          "如需保存结果，接入 Cloudflare R2。",
        ],
        faq: [
          {
            question: "支持哪些尺寸？",
            answer: "方形（1024 × 1024）、横向（1536 × 1024）和纵向（1024 × 1536）。",
          },
          {
            question: "生成的图片会被保存吗？",
            answer:
              "默认不会，图片会直接返回给浏览器。模板自带 Cloudflare R2 上传功能，你可以用它来保存图片。",
          },
        ],
      },
    },
  },
  {
    slug: "mcp-server",
    published: true,
    content: {
      en: {
        title: "Offer your SaaS as an MCP server",
        description:
          "Let Claude, ChatGPT and other AI agents use your product through a built-in, authenticated Model Context Protocol server.",
        intro:
          "More and more software is operated by AI agents on behalf of their users. A Model Context Protocol server lets those agents call your product directly, with the customer's own account and credits.",
        benefits: [
          {
            title: "Uses the API keys you already issue",
            description:
              "Customers create a key in their settings and paste it into their client. Revoking it cuts access immediately.",
          },
          {
            title: "Agents pay like users",
            description:
              "Completions requested over MCP are metered and charged to the same credit balance.",
          },
          {
            title: "Works with old and new clients",
            description:
              "The endpoint answers the stateless 2026-07-28 protocol as well as earlier versions with an initialize handshake.",
          },
        ],
        steps: [
          "Deploy the app and create an API key under Settings.",
          "Add https://your-domain/api/mcp to your MCP client with the key as a Bearer token.",
          "Add your own tools in src/lib/mcp/server.ts, each with a Zod schema.",
        ],
        faq: [
          {
            question: "Which tools are included?",
            answer:
              "Reading the credit balance, listing models, generating completions and listing workspaces.",
          },
          {
            question: "Does it need a long-running server?",
            answer:
              "No. Requests are stateless and answered with plain JSON, so it runs on serverless platforms.",
          },
        ],
      },
      zh: {
        title: "把你的 SaaS 变成 MCP 服务器",
        description:
          "通过内置的、带身份验证的 Model Context Protocol 服务器，让 Claude、ChatGPT 等 AI 智能体直接使用你的产品。",
        intro:
          "越来越多的软件由 AI 智能体代替用户操作。Model Context Protocol 服务器让这些智能体可以直接调用你的产品，并使用客户自己的账号和积分。",
        benefits: [
          {
            title: "沿用现有 API 密钥",
            description: "客户在设置中创建密钥并粘贴到客户端即可，撤销后立即失效。",
          },
          {
            title: "智能体与用户同样计费",
            description: "通过 MCP 发起的生成请求会按用量计费，并从同一积分余额中扣除。",
          },
          {
            title: "兼容新旧客户端",
            description:
              "同一端点既支持无状态的 2026-07-28 协议，也支持使用 initialize 握手的早期版本。",
          },
        ],
        steps: [
          "部署应用，并在设置中创建 API 密钥。",
          "在 MCP 客户端中添加 https://你的域名/api/mcp，并将密钥设为 Bearer Token。",
          "在 src/lib/mcp/server.ts 中添加你自己的工具，每个工具使用 Zod 定义参数。",
        ],
        faq: [
          {
            question: "内置了哪些工具？",
            answer: "查询积分余额、列出模型、生成文本以及列出工作区。",
          },
          {
            question: "需要常驻服务器吗？",
            answer: "不需要。请求是无状态的，直接返回 JSON，可以运行在 Serverless 平台上。",
          },
        ],
      },
    },
  },
];

export function getPublishedUseCases(): UseCase[] {
  return useCases.filter((useCase) => useCase.published);
}

export function getUseCase(slug: string): UseCase | undefined {
  return getPublishedUseCases().find((useCase) => useCase.slug === slug);
}
