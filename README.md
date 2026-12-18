<div align="center">

# SoloSaaS

**The 2026 Agent-Native, Multi-MoR, GEO-Ready Open-Source AI SaaS Starter Kit**

Ship global AI SaaS products in days — built with Next.js 15, React 19, Better Auth, Drizzle ORM, unified multi-gateway payments (Stripe, Creem, Polar.sh, Dodo Payments), a built-in MCP Server, and first-class GEO/pSEO.

<p>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Next.js-15.5-black?logo=next.js" alt="Next.js 15.5" />
  <img src="https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white" alt="TypeScript 5.7" />
  <img src="https://img.shields.io/badge/Better%20Auth-1.7-0F172A" alt="Better Auth" />
  <img src="https://img.shields.io/badge/Drizzle%20ORM-PostgreSQL-C5F74F?logo=drizzle&logoColor=black" alt="Drizzle ORM" />
</p>

<p>
  <a href="https://solo.ai80.vip"><strong>Live Demo</strong></a> ·
  <a href="#5-minute-quick-start">Quick Start</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#built-in-mcp-server">MCP Server</a> ·
  <a href="./README.zh-CN.md"><strong>简体中文</strong></a>
</p>

</div>

---

## Why SoloSaaS (2026 Edition)?

Most legacy SaaS boilerplates were designed for 2023–2024: single payment provider lock-in, hardcoded legacy chat models, flat request counters, and zero support for AI agents or Generative Engine Optimization (GEO). **SoloSaaS** is a clean-room MIT starter rebuilt for how indie developers ship global AI products at the end of 2026:

- **Post–Lemon Squeezy Multi-Gateway & MoR Payments** — Unified checkout, portal, and webhook layer supporting **Stripe**, **Creem**, **Polar.sh**, and **Dodo Payments**. Route automatically by currency/region, let MoRs handle global VAT/sales tax, and converge webhooks safely via **Canonical Re-fetch** (re-querying authoritative provider state before atomic DB writes) + **FIFO expiring credit batches**.
- **Agent-Native Built-in MCP Server (`/api/mcp`)** — Expose your SaaS capabilities directly to Claude Code, Cursor, and external AI agents over Streamable HTTP JSON-RPC 2.0 (supporting both `2026-07-28` and legacy `2025-11-25` specs), authenticated with user-managed Bearer API keys.
- **2026 Multi-Provider AI Registry & Token Metering** — Pre-wired for OpenAI, Anthropic, Google, DeepSeek, Groq, OpenRouter, and custom OpenAI-compatible endpoints via Vercel AI SDK v4, with **token-weighted credit billing** instead of naive per-message counters.
- **Built-in GEO & Programmatic SEO** — Native `/llms.txt`, `/llms-full.txt`, AI-crawler-aware `/robots.txt`, localized `/sitemap.xml`, JSON-LD structured data, Velite MDX blog/docs, and a `/use-cases/[slug]` Programmatic SEO engine.
- **Multi-Tenant Growth & Production Hardening** — Workspaces/Organizations with RBAC & email invitations, Referral/Affiliate engine with FIFO reward credits, public Waitlist, Cloudflare Turnstile verification, distributed rate limiting (Upstash REST + PostgreSQL atomic bucket fallback), and audit logging.
- **Deploy Anywhere (Zero Lock-In)** — Ships with a multi-stage `Dockerfile`, Cloudflare Workers (`wrangler.jsonc` + `open-next.config.ts`), VPS/PM2 (`ecosystem.config.js`), Vercel (`vercel.json`), and a `/api/health` readiness probe.

---

## Architecture

```mermaid
flowchart TB
    subgraph Clients["Clients & External AI Agents"]
        Browser["Web App (en / zh)<br/>Next.js 15 + React 19"]
        Agent["AI Agents (Claude Code / Cursor)<br/>Streamable HTTP JSON-RPC 2.0"]
        Crawler["Search & AI Crawlers<br/>/llms.txt · /sitemap.xml · JSON-LD"]
    end

    subgraph Edge["Next.js App Router + Security Layer"]
        MW["next-intl Routing · Turnstile · Distributed Rate Limit<br/>(Upstash REST + Postgres Bucket Fallback)"]
    end

    subgraph Domains["Core Bounded Domains"]
        Auth["Auth & Multi-Tenant Orgs<br/>Better Auth · OAuth · WeChat QR<br/>Workspaces · RBAC · Audit Log"]
        Billing["Unified Billing & MoR Router<br/>Stripe · Creem · Polar · Dodo<br/>Canonical Re-fetch · FIFO Credits"]
        AI["AI Runtime & MCP Server (/api/mcp)<br/>Vercel AI SDK · Token Metering<br/>API Key Auth · Built-in Tools"]
        Growth["Growth & GEO Engine<br/>Referrals · Waitlist · Coupons<br/>Velite MDX · /use-cases/[slug]"]
    end

    subgraph Infra["Data & External Services"]
        PG[("PostgreSQL + Drizzle ORM<br/>26 Tables")]
        R2[("Cloudflare R2<br/>Uploads & Avatars")]
        Mail["Resend + React Email"]
        PayGW["Stripe / Creem / Polar / Dodo"]
        LLM["OpenAI / Anthropic / Google<br/>DeepSeek / Groq / OpenRouter"]
    end

    Browser --> MW
    Agent --> MW
    Crawler --> MW

    MW --> Auth
    MW --> Billing
    MW --> AI
    MW --> Growth

    Auth --> PG
    Auth --> Mail
    Billing --> PG
    Billing <--> PayGW
    AI --> PG
    AI --> LLM
    Growth --> PG
    Growth --> R2
```

---

## Module & Tech Stack Matrix

| Domain | Stack & Implementation | Key Paths |
|---|---|---|
| **Framework & UI** | Next.js 15.5 (App Router, Turbopack), React 19, Tailwind CSS 4, shadcn/ui + Radix UI, Biome 2 | `src/app/`, `src/components/` |
| **Database & ORM** | PostgreSQL + Drizzle ORM 0.45 (26 tables) | `src/db/schema/`, `drizzle.config.ts` |
| **Authentication** | Better Auth 1.7 (Email/Password, GitHub, Google, LinuxDo OAuth, WeChat QR, Admin plugin) | `src/lib/auth/`, `src/app/api/auth/` |
| **Multi-Tenant Orgs** | Workspaces, RBAC (`owner` / `admin` / `member`), email invitations | `src/lib/organizations/`, `src/app/api/organizations/` |
| **Payments & MoR** | Stripe, Creem, Polar.sh, Dodo Payments, smart router, Canonical Re-fetch webhooks | `src/lib/payment/`, `src/app/api/webhooks/` |
| **Credits & Coupons** | FIFO expiring credit batches, atomic deduction, coupon redemption, daily cron jobs | `src/lib/ai/credits.ts`, `src/app/api/cron/` |
| **AI & MCP Server** | Vercel AI SDK v4, multi-provider model registry, token metering, Streamable HTTP MCP | `src/lib/ai/`, `src/lib/mcp/`, `src/app/api/mcp/` |
| **Growth & Security** | Referrals/affiliates, Waitlist, Cloudflare Turnstile, distributed rate limit, audit logs | `src/lib/growth/`, `src/lib/security/`, `src/lib/rate-limit/` |
| **GEO, SEO & Content** | `/llms.txt`, `/llms-full.txt`, `robots.ts`, `sitemap.ts`, pSEO `/use-cases/[slug]`, Velite MDX, `next-intl` | `src/config/pseo.config.ts`, `content/` |
| **Storage, Mail & Analytics** | Cloudflare R2, Resend + React Email, PostHog, Plausible | `src/mail/`, `src/app/api/upload/` |

---

## 5-Minute Quick Start

### Prerequisites

- **Node.js 22+** and **pnpm 10+**
- **PostgreSQL 15+** (local, Docker, Neon, Supabase, or Railway)

### 1. Clone & Install

```bash
git clone https://github.com/yiancode/solosass-template.git
cd solosass-template
pnpm install
```

### 2. Configure Environment

```bash
cp .env.example .env.local
```

Minimum required variables to run locally:

```env
NEXT_PUBLIC_APP_URL="http://localhost:3000"
DATABASE_URL="postgresql://user:password@localhost:5432/solosass"
BETTER_AUTH_SECRET="replace-with-32-plus-char-random-secret"
CRON_SECRET="replace-with-random-cron-secret"
```

> **Zero-friction setup:** Unconfigured OAuth providers and payment gateways are skipped automatically. When `RESEND_API_KEY` is omitted, email/password sign-ups work immediately without blocking on email verification (verification turns on automatically once `RESEND_API_KEY` is set).

### 3. Push Database Schema & Start

```bash
pnpm db:push
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) — your SaaS is live!

---

## Built-in MCP Server

Generate an API key in **Settings → API Keys** (`/settings/api-keys`), then connect any MCP client (Claude Code, Cursor, etc.) directly to your SaaS:

```bash
claude mcp add --transport http solosaas https://your-domain.com/api/mcp \
  --header "Authorization: Bearer sk-..."
```

Built-in MCP tools (defined with Zod schemas in `src/lib/mcp/server.ts`):
- `get_account_credits` — Check the authenticated user's real-time credit balance
- `list_ai_models` — List enabled AI models and estimated credit costs
- `generate_completion` — Run metered AI completions charged directly against FIFO credits

---

## Multi-Gateway Payments & Webhooks

Configure one or more gateways in `.env.local` and tune routing rules in `src/config/site.config.ts`:

| Gateway | Type | Webhook Endpoint | Events to Subscribe |
|---|---|---|---|
| **Stripe** | Direct Processor | `/api/webhooks/stripe` | `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.*`, `invoice.paid` |
| **Creem** | Merchant of Record | `/api/webhooks/creem` | All checkout & subscription events |
| **Polar.sh** | Open-Source MoR | `/api/webhooks/polar` | `order.paid`, `subscription.*` |
| **Dodo Payments** | Merchant of Record | `/api/webhooks/dodo` | `payment.succeeded`, `subscription.*` |

---

## Deployment

SoloSaaS is architected to deploy cleanly across four targets:

1. **Docker / Self-Hosted**: `docker build -t solosaas . && docker run -p 3000:3000 --env-file .env.local solosaas`
2. **Cloudflare Workers**: Pre-configured with `wrangler.jsonc` and `open-next.config.ts`
3. **VPS / PM2**: Build standalone output (`pnpm build`) and run via `ecosystem.config.js`
4. **Vercel**: Import repository directly; `vercel.json` configures daily credit cron jobs automatically

> **Non-Vercel Cron Jobs:** Schedule daily authenticated requests to `/api/cron/subscription-credits` and `/api/cron/expire-credits` with header `Authorization: Bearer $CRON_SECRET`. Health check is available at `GET /api/health`.

---

## Testing & Verification

```bash
pnpm lint                       # Biome lint & format check
pnpm exec tsc --noEmit          # TypeScript strict check
pnpm test                       # Unit test suite (payments, credits, MCP, metering, guards)
RUN_DB_INTEGRATION_TESTS=1 pnpm test:integration  # Real Postgres integration tests (non-prod DB!)
```

---

## Contributing & License

Contributions, issues, and feature requests are welcome! Feel free to open a PR or start a GitHub Discussion.

This project is clean-room built and released under the **[MIT License](./LICENSE)**.

