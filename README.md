<div align="center">

**English** | [简体中文](./README.zh-CN.md)

[![SoloSaaS — Open-source AI SaaS starter for Next.js](docs/social-preview.png)](https://solo.ai80.vip)

# SoloSaaS

**The agent-native AI SaaS starter kit for indie developers. 2026 edition.**

Four payment gateways behind one interface, an MCP server your users' agents can call,<br/>
token-metered credits and GEO built in. One MIT-licensed Next.js 15 codebase.

[![License: MIT](https://img.shields.io/badge/license-MIT-16a34a)](./LICENSE)
[![Next.js 15](https://img.shields.io/badge/Next.js-15.5-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Better Auth](https://img.shields.io/badge/Better_Auth-1.7-1f2937)](https://www.better-auth.com)
[![Drizzle ORM](https://img.shields.io/badge/Drizzle_ORM-0.45-C5F74F?logo=drizzle&logoColor=black)](https://orm.drizzle.team)
[![MCP](https://img.shields.io/badge/MCP-Streamable_HTTP-6d28d9)](https://modelcontextprotocol.io)

[**Live Demo**](https://solo.ai80.vip) · [Quickstart](#quickstart) · [Architecture](#architecture) · [MCP Server](#mcp-server) · [Deployment](#deployment)

<a href="./public/landing/solosaas-demo-1080p.mp4">
  <img src="./docs/demo/solosaas-demo.gif" alt="SoloSaaS product demo" width="960" />
</a>

[Watch full 1080p Demo (48s)](./public/landing/solosaas-demo-1080p.mp4)

</div>

---

## Why SoloSaaS

Most SaaS boilerplates still assume one payment processor, a flat price per chat message and visitors who are always human. SoloSaaS is built for how AI products are sold at the end of 2026.

- **Multi-MoR payments for the post-Lemon Squeezy era.** Stripe plus three merchants of record (Creem, Polar and Dodo Payments) sit behind one `PaymentProvider` interface. Which gateway a customer gets is configuration, not code: `siteConfig.payment` maps currencies and locales to gateways, with a default and a fallback order. Out of the box, CNY goes to Stripe for WeChat Pay and Alipay.
- **Canonical Re-fetch webhooks.** A webhook is only a signal that something changed. Each delivery is signature-checked, deduplicated in `webhook_event`, and then the subscription is fetched again from the gateway's API before anything is written. Duplicate, delayed and out-of-order events all converge on the same row, and credit grants are keyed by payment so retries never pay out twice.
- **Agent-native, with a built-in MCP server.** `POST /api/mcp` speaks Streamable HTTP: MCP `2026-07-28`, plus `2025-11-25`, `2025-06-18` and `2025-03-26` through the `initialize` handshake. Users create an API key in Settings and connect Claude Code, Cursor or any MCP client. Agents can read the balance, list models and workspaces, and run completions that are billed exactly like the web app.
- **Token-weighted FIFO credits.** A request costs its real input and output tokens × the model's list price × your markup, converted at what one credit is worth. The worst case is held before the call and settled afterwards, with the unused part returned to the batches it came from. Batches are spent earliest-expiry first, so purchases, subscription grants and gifts expire predictably.
- **GEO and pSEO, built in.** `/llms.txt` and `/llms-full.txt` are generated from your docs, use cases and pricing. `robots.txt` names the AI crawlers it welcomes (GPTBot, ClaudeBot, PerplexityBot and others). JSON-LD, a localized sitemap, an RSS feed and config-driven `/use-cases/[slug]` pages are included.
- **Workspaces with RBAC.** Organizations with `owner`, `admin` and `member` roles, email invitations, and subscriptions bought on behalf of a workspace. All role rules live in one pure module, `lib/organizations/policy.ts`, shared by the API and the UI.
- **Deploy anywhere.** A multi-stage Dockerfile with a health check, a VPS + PM2 setup, `vercel.json` with the cron jobs, and an OpenNext config for Cloudflare Workers.

## Architecture

```mermaid
flowchart LR
    subgraph clients["Clients and agents"]
        crawlers["Search and AI crawlers<br/>GPTBot · ClaudeBot"]
        web["Web app<br/>English · 中文"]
        agents["Claude Code · Cursor<br/>any MCP client"]
    end

    subgraph app["Next.js 15 App Router"]
        intl["next-intl middleware<br/>locale routing"]
        auth["Better Auth<br/>OAuth · WeChat QR<br/>email · admin"]
        guards["Security<br/>API keys · Turnstile<br/>rate limits · audit log"]
    end

    subgraph engines["Core engines"]
        geo["GEO and pSEO<br/>llms.txt · sitemap<br/>JSON-LD · use cases"]
        pay["Multi-MoR<br/>payment router<br/>Canonical Re-fetch"]
        ai["Vercel AI SDK v4<br/>token-weighted<br/>FIFO credits"]
        mcp["MCP server<br/>POST /api/mcp<br/>4 tools · 3 resources"]
    end

    subgraph data["Data and services"]
        mail["Resend<br/>email"]
        gateways["Stripe · Creem<br/>Polar · Dodo"]
        llms["OpenAI · Anthropic<br/>Google · DeepSeek<br/>Groq · OpenRouter"]
        pg[("PostgreSQL<br/>Drizzle ORM<br/>26 tables")]
        r2[("Cloudflare R2<br/>uploads")]
    end

    crawlers --> intl
    web --> intl
    web --> auth
    agents -- "Bearer API key" --> guards
    intl --> geo
    auth --> pay
    auth --> ai
    guards --> mcp
    pay --> mail
    pay <-- "verify, re-fetch" --> gateways
    pay --> pg
    ai --> pg
    ai --> llms
    mcp --> pg
```

Pages go through the next-intl middleware. API routes authenticate on their own: a Better Auth session, an API key for MCP, a signature for webhooks or `CRON_SECRET` for cron jobs. Business logic only talks to the engines in `src/lib`, never to a gateway or model provider directly. Uploads and avatars go to R2; Resend sends verification, receipts and invitations.

## Features

| Area | What you get | Code |
|---|---|---|
| **Auth** | Better Auth with email and password (verification turns on once Resend is configured), GitHub, Google, LinuxDo and WeChat QR login, plus the admin plugin for roles and bans | `src/lib/auth/`, `src/app/api/wechat/` |
| **Payments** | Monthly and yearly subscriptions, one-time credit packs, the gateway's customer portal, checkout on behalf of a workspace | `src/lib/payment/` |
| **Credits** | FIFO batches with expiry, hold and settle for AI calls, redeem codes, daily cron jobs for renewals and expiry | `src/lib/ai/credits.ts`, `src/app/api/cron/` |
| **AI** | Chat with saved history, image generation, a 14-model registry with per-model prices, token metering | `src/lib/ai/`, `src/app/api/ai/` |
| **MCP server** | 4 tools and 3 resources over Streamable HTTP, authenticated with per-user API keys | `src/lib/mcp/`, `src/app/api/mcp/` |
| **Workspaces** | Organizations, `owner` / `admin` / `member` roles, email invitations that expire after 7 days | `src/lib/organizations/` |
| **Growth** | Referrals (100 credits to the referrer, 50 to the new user, 20% commission recorded), waitlist with Cloudflare Turnstile | `src/lib/growth/`, `src/app/api/waitlist/` |
| **GEO, SEO and content** | `/llms.txt`, `/llms-full.txt`, `robots.txt`, `sitemap.xml`, `feed.xml`, JSON-LD, Velite MDX blog and docs, 3 example use-case pages | `src/config/pseo.config.ts`, `content/` |
| **Admin** | Overview with revenue and AI usage, user management with per-user credit history, redeem codes, webhook logs | `src/app/[locale]/(admin)/` |
| **Platform** | Rate limiting on Upstash Redis or Postgres, audit log, API keys, in-app notifications, `/api/health` | `src/lib/rate-limit.ts`, `src/lib/audit.ts` |
| **Email and files** | Resend with 6 React Email templates, uploads and avatars on Cloudflare R2 | `src/mail/`, `src/lib/storage/` |
| **UI and i18n** | Tailwind CSS 4, shadcn/ui, dark mode, English and Chinese through next-intl, PostHog and Plausible | `src/components/`, `src/i18n/` |

## Payment providers

Configure one gateway or all four. A gateway without credentials, or without a price for the item being bought, is skipped by the router.

| Gateway | Role | Credentials | Webhook endpoint | Signature | Events to send | Test mode |
|---|---|---|---|---|---|---|
| **Stripe** | Payment processor | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | `/api/webhooks/stripe` | `stripe-signature` (Stripe SDK) | `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.*`, `invoice.paid` | `sk_test_` keys |
| **Creem** | Merchant of record | `CREEM_API_KEY`, `CREEM_WEBHOOK_SECRET` | `/api/webhooks/creem` | `creem-signature` (HMAC-SHA256) | All | `creem_test_` keys |
| **Polar** | Merchant of record | `POLAR_ACCESS_TOKEN`, `POLAR_WEBHOOK_SECRET` | `/api/webhooks/polar` | Standard Webhooks | `order.paid`, `subscription.*` | `POLAR_SERVER=sandbox` |
| **Dodo Payments** | Merchant of record | `DODO_PAYMENTS_API_KEY`, `DODO_PAYMENTS_WEBHOOK_KEY` | `/api/webhooks/dodo` | Standard Webhooks | `payment.succeeded`, `subscription.*` | `DODO_PAYMENTS_ENVIRONMENT=test_mode` |

Each gateway also needs product or price IDs for the Pro plan (monthly and yearly) and the three credit packs, for example `STRIPE_PRO_MONTHLY_PRICE_ID` or `POLAR_CREDITS_500_PRODUCT_ID`. See [`.env.example`](./.env.example).

**How a gateway is chosen** (`src/lib/payment/router.ts`): a gateway the customer explicitly asks for is used or refused, never silently swapped. Otherwise the first available one wins, in this order: by currency, by locale, the default, then the fallback order. The shipped config:

```ts
payment: {
  defaultProvider: "stripe",
  byCurrency: { cny: "stripe" }, // WeChat Pay and Alipay
  byLocale: {},
  fallbackOrder: ["polar", "dodo", "creem", "stripe"], // merchants of record first
},
```

To add a gateway, implement the `PaymentProvider` interface in `src/lib/payment/types.ts`. Never trust the subscription state inside a webhook: call `syncSubscription`, which re-fetches it.

## Quickstart

You need Node.js 22, pnpm 10 and a PostgreSQL database (local, Docker, Neon, Supabase, …).

```bash
git clone https://github.com/yiancode/solosass-template.git
cd solosass-template
pnpm install
cp .env.example .env.local
```

Edit `.env.local`. Four values are enough to run locally:

```env
NEXT_PUBLIC_APP_URL=http://localhost:3000
DATABASE_URL=postgresql://user:password@localhost:5432/solosass
BETTER_AUTH_SECRET=   # openssl rand -base64 32
CRON_SECRET=          # any random string
```

> [!IMPORTANT]
> `.env.example` contains placeholders such as `RESEND_API_KEY=re_...` and `STRIPE_SECRET_KEY=sk_test_...`. Any non-empty value counts as configured, so clear the ones for services you have not set up yet. Without `RESEND_API_KEY`, email sign-up works without a verification step.

Create the tables and start the dev server:

```bash
pnpm db:push
pnpm dev
```

Open <http://localhost:3000> and sign up. To open the admin dashboard, give your account the admin role:

```sql
UPDATE "user" SET role = 'admin' WHERE email = 'you@example.com';
```

Add an AI key (for example `OPENAI_API_KEY`) to use chat, and keep `siteConfig.ai.enabledModels` limited to models whose provider key you have set. Product copy, plans, credit packs, routing and AI pricing all live in [`src/config/site.config.ts` (including `siteConfig.features` to toggle AI chat, AI image generation, and MCP on/off)](./src/config/site.config.ts).

## MCP Server

Every user can connect their own AI agent to their account. Create a key at **Settings → API Keys** (`/settings/api-keys`). Keys look like `sk-` followed by 64 hex characters. The database keeps only a SHA-256 hash and a short prefix for display.

Connect Claude Code:

```bash
claude mcp add --transport http solosaas https://your-domain.com/api/mcp \
  --header "Authorization: Bearer sk-your-api-key"
```

For a local dev server, use `http://localhost:3000/api/mcp`. Any MCP client that supports Streamable HTTP and a custom `Authorization` header works the same way.

| Tools | |
|---|---|
| `get_account_credits` | Current credit balance |
| `list_ai_models` | Enabled models with estimated credits per message |
| `generate_completion` | Run a prompt on a model; billed by tokens, limited to 20 calls per minute |
| `list_organizations` | Workspaces the user belongs to, with their role |

| Resources | |
|---|---|
| `solosaas://account` | Balance and workspaces |
| `solosaas://models` | Models and prices in credits |
| `solosaas://plans` | Subscription plans and credit packs |

The endpoint is stateless and answers with plain JSON, so it also runs on serverless hosts. Requests with a foreign `Origin` header are refused (DNS rebinding protection) and bodies are capped at 1 MB. To check a key from the command line:

```bash
curl -s https://your-domain.com/api/mcp \
  -H "Authorization: Bearer $SOLOSAAS_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

Add your own tools in `src/lib/mcp/server.ts`: each one is a Zod schema plus a handler.

## Environment variables

The full list with comments is in [`.env.example`](./.env.example).

| Group | Variables | Needed |
|---|---|---|
| App | `NEXT_PUBLIC_APP_URL` | Always. Baked in at build time |
| Database | `DATABASE_URL` | Always |
| Auth | `BETTER_AUTH_SECRET` | Always. In production the app throws without it |
| Cron | `CRON_SECRET` | For the daily credit jobs. Without it they reject every request |
| OAuth | `GITHUB_CLIENT_ID/SECRET`, `GOOGLE_CLIENT_ID/SECRET`, `LINUXDO_CLIENT_ID/SECRET` | For each provider in `siteConfig.auth.enabledProviders` |
| WeChat | `WECHAT_APP_ID`, `WECHAT_APP_SECRET` | For WeChat QR login |
| Payments | `STRIPE_*`, `CREEM_*`, `POLAR_*`, `DODO_*` | At least one gateway to sell anything |
| AI | `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_AI_API_KEY`, `DEEPSEEK_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `TOGETHER_AI_API_KEY` | Keys for the models you enable |
| Email | `RESEND_API_KEY`, `RESEND_FROM` | For verification, password reset, receipts and invitations |
| Storage | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_URL` | For uploads and avatars |
| Abuse protection | `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Optional. Rate limits fall back to Postgres |
| Analytics | `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`, `NEXT_PUBLIC_PLAUSIBLE_DOMAIN` | Optional |

## Deployment

`next.config.ts` builds a standalone server, so the same build runs on every target below.

| Target | Files | Commands | Notes |
|---|---|---|---|
| **Vercel** | `vercel.json` | Import the repo, set the env vars, deploy | Cron jobs are registered for you (00:00 and 01:00 UTC) |
| **Docker** | `Dockerfile` | `docker build --build-arg NEXT_PUBLIC_APP_URL=https://yourdomain.com -t solosass .`<br/>`docker run -p 3000:3000 --env-file .env.production solosass` | Node 22 Alpine, runs as a non-root user, `HEALTHCHECK` on `/api/health?strict=1`. Pass `NEXT_PUBLIC_*` as build args, secrets at runtime |
| **VPS + PM2** | `ecosystem.config.js`, `deploy.sh` | `pnpm build`, copy `.next/standalone`, `.next/static` and `public` to the server, then `pm2 start ecosystem.config.js` | Both files point at the demo server. Change `cwd`, the log paths and the SSH target first |
| **Cloudflare Workers** | `wrangler.jsonc`, `open-next.config.ts` | `pnpm add -D @opennextjs/cloudflare wrangler`<br/>`pnpm exec opennextjs-cloudflare build`<br/>`pnpm exec opennextjs-cloudflare deploy` | Set secrets with `wrangler secret put`. Use Hyperdrive with caching off. Not yet tested in production |

Off Vercel, call the two cron routes once a day from any scheduler:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://yourdomain.com/api/cron/subscription-credits
curl -H "Authorization: Bearer $CRON_SECRET" https://yourdomain.com/api/cron/expire-credits
```

Run `pnpm db:push` against the production database before you start a new version. `GET /api/health` returns `200` when the app can reach the database and `503` when it cannot. More detail: [`content/docs/deployment.en.mdx`](./content/docs/deployment.en.mdx).

## Development

```bash
pnpm dev                    # Velite (watch) + Next.js with Turbopack
pnpm lint                   # Biome
pnpm typecheck              # Velite + type check
pnpm test                   # unit tests
pnpm db:generate            # create a Drizzle migration
pnpm db:studio              # browse the database
pnpm email                  # preview email templates on port 3333

# Integration tests need a real database. Never point them at production.
RUN_DB_INTEGRATION_TESTS=1 pnpm test:integration
```

```text
src/
├── app/[locale]/        pages: (marketing), (auth), (dashboard), (admin)
├── app/api/             route handlers: payment, webhooks, ai, mcp, cron, …
├── config/              site.config.ts (product), pseo.config.ts (use-case pages)
├── db/schema/           Drizzle schema, 26 tables
├── lib/payment/         gateways, router, webhook handler, subscription sync
├── lib/ai/              model registry, providers, metering, credits
├── lib/mcp/             MCP protocol, HTTP transport, tools and resources
├── lib/organizations/   workspaces and role policy
└── i18n/locales/        en.json, zh.json
```

**Known limitations:** sign-ups through WeChat QR are not attributed to referrals; referral commissions are recorded but not paid out automatically; the Cloudflare Workers target has not been verified in a real deployment yet.

## License

[MIT](./LICENSE) © 2026 yiancode. Use it for commercial products, fork it, ship it.

<div align="center">

[Back to top](#solosaas) · [简体中文](./README.zh-CN.md)

</div>
