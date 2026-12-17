/**
 * SoloSaaS - Global Site Configuration
 *
 * Modify this file to customize all content and features of your product.
 * No need to touch other files for basic customization.
 */

import type { PaymentRoutingConfig } from "../lib/payment/router";

export const siteConfig = {
  // Basic info
  name: "SoloSaaS",
  description: "An AI SaaS template for indie developers. Ship fast, ship smart.",
  url: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  ogImage: "/og.png",

  // Landing page content
  landing: {
    hero: {
      badge: "Built for indie developers",
      headline: "Build your AI SaaS,\nship in days not months",
      subheadline:
        "A complete Next.js template with auth, payments, AI, and everything you need to launch your SaaS product.",
      ctaPrimary: { text: "Get Started Free", href: "/sign-up" },
      ctaSecondary: { text: "View on GitHub", href: "https://github.com" },
    },

    features: [
      {
        icon: "🔐",
        title: "Authentication",
        description:
          "GitHub, Google, LinuxDo, WeChat QR login, and email/password with Better Auth.",
      },
      {
        icon: "💳",
        title: "Payments",
        description:
          "Stripe and Creem integration with subscriptions, one-time payments, and credit packs.",
      },
      {
        icon: "🤖",
        title: "AI Ready",
        description:
          "Multi-model support: OpenAI, Anthropic, Google, DeepSeek, Groq via Vercel AI SDK.",
      },
      {
        icon: "🌍",
        title: "Internationalization",
        description: "Built-in Chinese/English support with next-intl. Easy to add more languages.",
      },
      {
        icon: "🎨",
        title: "Beautiful UI",
        description: "Tailwind CSS 4 + shadcn/ui + dark mode. Responsive and accessible.",
      },
      {
        icon: "📊",
        title: "Admin Dashboard",
        description: "Manage users, view revenue, monitor AI usage. Role-based access control.",
      },
    ],

    testimonials: [
      {
        name: "Alex Chen",
        handle: "@alexchen",
        avatar: "/avatars/alex.jpg",
        text: "Launched my AI writing tool in 3 days using this template. The payment integration alone saved me a week.",
      },
      {
        name: "Sarah Kim",
        handle: "@sarahkim",
        avatar: "/avatars/sarah.jpg",
        text: "Finally a template that handles WeChat login properly. My Chinese users are happy!",
      },
      {
        name: "Marcus Lee",
        handle: "@marcuslee",
        avatar: "/avatars/marcus.jpg",
        text: "The credit system with FIFO batch expiry is exactly what I needed for my token-based product.",
      },
    ],

    faq: [
      {
        question: "What AI models are supported?",
        answer:
          "OpenAI (GPT-4o, o1), Anthropic (Claude 3.5), Google (Gemini), DeepSeek, Groq (Llama), and any OpenAI-compatible API via custom base URL.",
      },
      {
        question: "Can I use this for free?",
        answer:
          "Yes! The template itself is MIT licensed. You pay for the services you use (Stripe fees, API costs, hosting).",
      },
      {
        question: "Does it support CNY payments?",
        answer:
          "Yes. Stripe supports WeChat Pay and Alipay for CNY transactions. Set currency to 'cny' in the config.",
      },
      {
        question: "How do I deploy?",
        answer:
          "One-click deploy to Vercel. Set up your environment variables and you're live in minutes.",
      },
    ],

    logoCloud: [
      { name: "Next.js", logo: "/logos/nextjs.svg" },
      { name: "Stripe", logo: "/logos/stripe.svg" },
      { name: "Vercel", logo: "/logos/vercel.svg" },
      { name: "Anthropic", logo: "/logos/anthropic.svg" },
      { name: "OpenAI", logo: "/logos/openai.svg" },
    ],
  },

  // Payment routing (see src/lib/payment/router.ts)
  payment: {
    defaultProvider: "stripe",
    // Only Stripe offers WeChat Pay and Alipay here
    byCurrency: { cny: "stripe" },
    byLocale: {},
    // Merchants of record first: they handle VAT and sales tax for global sales
    fallbackOrder: ["polar", "dodo", "creem", "stripe"],
  } satisfies PaymentRoutingConfig as PaymentRoutingConfig,

  // Pricing plans
  plans: [
    {
      key: "free",
      name: "Free",
      monthlyPrice: 0,
      yearlyPrice: 0,
      credits: 100,
      popular: false,
      features: [
        "100 AI credits/month",
        "Access to basic models",
        "Community support",
        "1 project",
      ],
      stripePriceIds: { monthly: null, yearly: null },
      creemProductIds: { monthly: null, yearly: null },
      polarProductIds: { monthly: null, yearly: null },
      dodoProductIds: { monthly: null, yearly: null },
    },
    {
      key: "pro",
      name: "Pro",
      monthlyPrice: 19,
      yearlyPrice: 190,
      credits: 2000,
      popular: true,
      features: [
        "2000 AI credits/month",
        "Access to all models",
        "Priority support",
        "Unlimited projects",
        "API access",
      ],
      stripePriceIds: {
        monthly: process.env.STRIPE_PRO_MONTHLY_PRICE_ID || "",
        yearly: process.env.STRIPE_PRO_YEARLY_PRICE_ID || "",
      },
      creemProductIds: {
        monthly: process.env.CREEM_PRO_MONTHLY_PRODUCT_ID || "",
        yearly: process.env.CREEM_PRO_YEARLY_PRODUCT_ID || "",
      },
      polarProductIds: {
        monthly: process.env.POLAR_PRO_MONTHLY_PRODUCT_ID || "",
        yearly: process.env.POLAR_PRO_YEARLY_PRODUCT_ID || "",
      },
      dodoProductIds: {
        monthly: process.env.DODO_PRO_MONTHLY_PRODUCT_ID || "",
        yearly: process.env.DODO_PRO_YEARLY_PRODUCT_ID || "",
      },
    },
  ],

  // Credit packs (one-time purchase)
  creditPacks: [
    {
      key: "credits_500",
      credits: 500,
      price: 5,
      stripePriceId: process.env.STRIPE_CREDITS_500_PRICE_ID || "",
      creemProductId: process.env.CREEM_CREDITS_500_PRODUCT_ID || "",
      polarProductId: process.env.POLAR_CREDITS_500_PRODUCT_ID || "",
      dodoProductId: process.env.DODO_CREDITS_500_PRODUCT_ID || "",
      expiryDays: 365, // credits expire after 1 year
    },
    {
      key: "credits_2000",
      credits: 2000,
      price: 15,
      stripePriceId: process.env.STRIPE_CREDITS_2000_PRICE_ID || "",
      creemProductId: process.env.CREEM_CREDITS_2000_PRODUCT_ID || "",
      polarProductId: process.env.POLAR_CREDITS_2000_PRODUCT_ID || "",
      dodoProductId: process.env.DODO_CREDITS_2000_PRODUCT_ID || "",
      expiryDays: 365,
    },
    {
      key: "credits_10000",
      credits: 10000,
      price: 50,
      stripePriceId: process.env.STRIPE_CREDITS_10000_PRICE_ID || "",
      creemProductId: process.env.CREEM_CREDITS_10000_PRODUCT_ID || "",
      polarProductId: process.env.POLAR_CREDITS_10000_PRODUCT_ID || "",
      dodoProductId: process.env.DODO_CREDITS_10000_PRODUCT_ID || "",
      expiryDays: 365,
    },
  ],

  // AI configuration
  ai: {
    defaultModel: "gpt-4o-mini",
    systemPrompt: "You are a helpful AI assistant.",
    enabledModels: [
      "gpt-4o",
      "gpt-4o-mini",
      "claude-3-5-sonnet-20241022",
      "gemini-1.5-pro",
      "deepseek-chat",
      "llama-3.3-70b-versatile",
    ],
    freeModels: ["gpt-4o-mini", "deepseek-chat"],
    creditsPerMessage: {
      "gpt-4o": 10,
      "gpt-4o-mini": 1,
      "claude-3-5-sonnet-20241022": 10,
      "gemini-1.5-pro": 5,
      "deepseek-chat": 1,
      "llama-3.3-70b-versatile": 2,
    } as Record<string, number>,
  },

  // Auth configuration
  auth: {
    enabledProviders: ["github", "google", "linuxdo", "wechat", "email"] as string[],
    newUserCredits: 100, // credits given on registration
  },

  // Referral program (see src/lib/growth/referrals.ts)
  referrals: {
    enabled: true,
    referrerCredits: 100, // granted once the referred user verifies their email
    referredCredits: 50,
    creditExpiryDays: 365,
    maxRewardsPerMonth: 50, // per referrer, limits farming
    commissionRate: 0.2, // of the first payment; tracked here, paid out by you
    cookieDays: 30,
  },

  // Social links
  social: {
    twitter: "https://twitter.com/solosass",
    github: "https://github.com/solosass",
    discord: "https://discord.gg/solosass",
    email: "hello@solosass.com",
  },

  // Analytics (optional)
  analytics: {
    posthog: process.env.NEXT_PUBLIC_POSTHOG_KEY || "",
    posthogHost: process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
    plausible: process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN || "",
  },
} as const;

export type SiteConfig = typeof siteConfig;
