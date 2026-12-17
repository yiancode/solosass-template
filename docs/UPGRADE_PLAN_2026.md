# SoloSaaS 2026 Architecture & Upgrade Plan (Clean-Room)

> **Date**: 2026-12-18  
> **Target Repo**: `yiancode/solosass-template` (Live demo: `https://solo.ai80.vip/`)  
> **Design Principle**: 100% clean-room architecture built on MIT / Apache-2.0 open-source foundations. Zero code copied from any commercial/paid template.

---

## 1. Why 2024–2025 出海 SaaS Templates Are Outdated in Late 2026

Based on late-2026 X (Chinese & English indie SaaS communities) and GitHub ecosystem research, classic 2024–2025 SaaS boilerplates suffer from six structural gaps:

1. **Payment / MoR Shakeup**:
   - **Lemon Squeezy is shutting down** (stops processing payments March 31, 2027), forcing mass migrations.
   - Relying solely on Stripe leaves ~30–35% of global/indie revenue on the table and blocks Chinese solo founders without US/HK entities.
   - Late-2026 standard is **Multi-Gateway + MoR Routing**: **Creem** (3.9% + $0.40, supports Alipay & embeddable payment links — top choice for Chinese indie devs), **Polar.sh** (5% + $0.50, MIT open-source MoR with native Better Auth plugin & usage-based billing), **Dodo Payments** (4% + $0.40), and **Stripe** (2.9% + $0.30 for US/EU cards).
   - **Canonical Re-fetch Webhooks**: Instead of trusting out-of-order webhook payloads, webhooks re-fetch the live subscription/order object from the provider API and atomically sync local DB state.
2. **From Single-User Chat Wrappers to Agent-Native Multi-Tenant SaaS**:
   - 2024 templates modeled `userId` only. Modern B2B/prosumer SaaS requires **Organizations / Workspaces**, team seats, RBAC (`owner | admin | member`), shared credit pools, and org-scoped API keys from day one.
   - AI features can no longer be a static chat box on outdated SDKs: late-2026 SaaS ships an **authenticated MCP Server (`/api/mcp`)** so Claude Code, Cursor, ChatGPT, and external agents can invoke the product natively, alongside **token-accurate credit metering** and multi-provider routing (OpenRouter / Anthropic / OpenAI / Google / DeepSeek).
3. **SEO Alone Is Dead — GEO (Generative Engine Optimization) Is Mandatory**:
   - Traditional sitemaps are not enough to win discovery in AI Search (ChatGPT Search, Perplexity, Gemini AI Overviews, Claude).
   - Modern出海 SaaS ships **`/llms.txt` & `/llms-full.txt`**, **JSON-LD structured data** (`SoftwareApplication`, `FAQPage`, `Article`, `BreadcrumbList`), **AI-crawler-aware `robots.ts`**, **Markdown-friendly docs/blog endpoints**, and a **Programmatic SEO (pSEO)** dynamic landing-page engine.
4. **Edge-First / $0-Launch Deployment Flexibility**:
   - Vercel bills scale harshly for indie devs. Late-2026 open-source starters support **multi-target deployment**: Vercel, self-hosted Docker/VPS, and **Cloudflare Workers** (`@opennextjs/cloudflare` + R2 + Hyperdrive/Neon) for near-$0 launch overhead.
5. **Built-in Growth Loops**:
   - Paid acquisition is expensive; indie出海 products rely on built-in **Referral / Affiliate tracking** (cookie + referral code + credit/commission ledger), **Waitlist / Lead capture**, and **Public Changelog & Feedback**.
6. **Production Hardening**:
   - In-memory `Map` + `setInterval` rate limiters break in serverless/edge runtimes. Modern templates use **DB/Redis-backed sliding-window rate limiting**, **Cloudflare Turnstile** bot protection, and structured **Audit Logs**.

---

## 2. Open-Source Reference Ecosystem (MIT / Apache-2.0)

| Layer | Recommended Open-Source Choice | License | Reference |
|---|---|---|---|
| Framework | Next.js 15/16 App Router + React 19 + TypeScript | MIT | `mickasmt/next-saas-stripe-starter` (★3k+), `dimah-kz/dimah-starter` |
| Auth & Multi-Tenancy | **Better Auth** (`organization`, `apiKey`, `admin`, `magicLink` / `passkey` plugins) | MIT | `better-auth/better-auth` |
| Database & ORM | **Drizzle ORM** + PostgreSQL (Neon / Supabase / Docker) | Apache-2.0 | `drizzle-team/drizzle-orm` |
| Payments & MoR | **Unified Payment Gateway**: Stripe + Creem + **Polar.sh** (`@polar-sh/sdk`) + **Dodo Payments** adapter | MIT | `polarsource/polar`, `creem-io` |
| AI & Agent Layer | **Vercel AI SDK** + **MCP Server** (`@modelcontextprotocol/sdk` or lightweight JSON-RPC Streamable HTTP) | Apache-2.0 / MIT | `vercel/ai`, `modelcontextprotocol/typescript-sdk` |
| Edge / Hosting | Vercel + Docker + **Cloudflare Workers** (`@opennextjs/cloudflare`) | MIT | `FlareStarter/flarestarter` (★475), `saasyland/saasyland.com` (★448) |
| SEO / GEO / Content | Velite MDX + `/llms.txt` + `/llms-full.txt` + JSON-LD + `robots.ts` + pSEO templates | MIT | Industry standard |
| Security & Ops | Postgres/Upstash Rate Limiter + **Cloudflare Turnstile** + Audit Logs | MIT | Open standards |

---

## 3. Audit of Current `yiancode/solosass-template`

### What Is Already Strong (Keep & Refine)
- Next.js 15.3 + React 19 + Tailwind CSS 4 + shadcn/ui + Biome 2 + Zod 4.
- Better Auth 1.4 with GitHub, Google, LinuxDo, WeChat QR, and Email/Password.
- Drizzle ORM 0.44 + Postgres with clean modular schemas (`auth`, `subscriptions`, `credits`, `ai`, `api-keys`, `coupons`, `notifications`, `webhooks`).
- Solid FIFO credit batch planner (`src/lib/ai/credit-batch-planner.ts`) with unit & integration tests.
- Stripe + Creem checkout & webhooks, Resend React Email templates, Cloudflare R2 upload, `next-intl` (en/zh), PostHog + Plausible, Velite blog/docs.

### Concrete Gaps to Close
1. **No Multi-Tenancy / Organizations**: All tables & APIs are single-user (`userId` only); no workspaces, roles, or team invites.
2. **Incomplete Payment Layer**:
   - `src/lib/payment/index.ts` uses CommonJS `require()` inside TypeScript ESM.
   - Missing **Polar.sh** and **Dodo Payments** adapters.
   - Missing **smart gateway router** (auto-select Creem/Polar/Stripe by region/currency/config).
   - Missing **canonical re-fetch webhook sync** helper for out-of-order/duplicate webhook resilience.
3. **Outdated AI & Missing Agent/MCP Layer**:
   - Hardcoded 2024 models (`gpt-4o`, `gpt-4o-mini`) and flat per-message credit deduction instead of token-weighted metering.
   - No **MCP Server** (`/api/mcp`) for agentic integrations.
   - No unified AI Gateway / fallback provider routing.
4. **Missing GEO & Technical SEO**:
   - No `src/app/robots.ts`, no `/llms.txt` or `/llms-full.txt`, no JSON-LD structured data components, no pSEO route scaffold.
   - `site.config.ts` has placeholder `https://github.com` CTA link.
5. **Missing Growth Modules**:
   - No Referral / Affiliate tracking & reward credits.
   - No Waitlist / Lead capture API & component.
   - No Audit Logs (`audit_log` table + helper) for admin & compliance visibility.
6. **Infrastructure & Security Gaps**:
   - `src/lib/rate-limit.ts` uses in-memory `Map` + `setInterval` for non-AI routes (fails across serverless/edge instances).
   - No Cloudflare Turnstile verification helper/component.
   - No Cloudflare Workers (`wrangler.jsonc` / `open-next.config.ts`) or production `Dockerfile`.

---

## 4. Target Bounded-Domain Architecture

```
src/
├── domains/ (or modularized under src/lib/ + src/db/schema/)
│   ├── identity/        # Better Auth + Organization/Workspace + RBAC + API Keys + Turnstile
│   ├── billing/         # Unified Payment Gateway (Stripe, Creem, Polar, Dodo) + Smart Router + Canonical Webhook Sync
│   ├── metering/        # FIFO Credit Batches + Token-Weighted AI Metering + Org Shared Credit Pool
│   ├── ai-agent/        # Updated Multi-Model Registry (2026 models) + Token Metering + MCP Server (/api/mcp)
│   ├── seo-geo/         # robots.ts, sitemap.ts, llms.txt, llms-full.txt, JSON-LD, pSEO engine
│   ├── growth/          # Referral/Affiliate tracking & credit rewards, Waitlist capture
│   └── ops/             # Audit Logs, Distributed Rate Limiter (DB/Upstash), Health/Readiness API
```

---

## 5. Phased Implementation Blueprint

> **VM Resource Guardrails**: `claude-vm` has 8GB RAM (use `NODE_OPTIONS="--max-old-space-size=3072"`) and limited free disk (~1.1GB). Avoid adding heavy unnecessary dependencies; prefer lightweight TypeScript implementations and standard Web APIs (`fetch`, `crypto.subtle`) over bloated SDKs where appropriate.

### Phase 1: Domain Schema & Core Infrastructure Hardening
1. **New Drizzle Schemas** (`src/db/schema/`, exported in `index.ts`):
   - `organizations.ts`: `organization`, `organizationMember` (`owner | admin | member`), `organizationInvite` (token, role, expiresAt, acceptedAt).
   - `referrals.ts`: `referralCode` (userId, code, clicks, signups, conversions), `referralEvent` (referrerId, referredUserId, status, rewardCredits, commissionCents).
   - `waitlist.ts`: `waitlistEntry` (email, source, locale, metadata, createdAt).
   - `audit.ts`: `auditLog` (actorId, organizationId, action, targetType, targetId, metadata JSONB, ipAddress, createdAt).
   - `rate-limits.ts`: `rateLimitBucket` (key, windowStart, count, expiresAt) for serverless-safe distributed rate limiting when Redis/Upstash is not configured.
   - Update `auth.ts` & `subscriptions.ts`: add `polarCustomerId`, `dodoCustomerId`, and extend `provider` union to `"stripe" | "creem" | "polar" | "dodo"`; add optional `organizationId` to `subscription` and `creditAccount`.
2. **Distributed Rate Limiter** (`src/lib/rate-limit.ts`):
   - Replace in-memory `Map` + `setInterval` with pluggable backend: Upstash REST Redis (if `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` set) -> Postgres `rate_limit_bucket` atomic upsert fallback -> safe memory fallback only in unit tests.
3. **Cloudflare Turnstile Helper** (`src/lib/security/turnstile.ts`):
   - Server-side `verifyTurnstileToken(token, ip)` using Cloudflare Siteverify API (gracefully bypassed if `TURNSTILE_SECRET_KEY` is unset in dev).
4. **Audit Logger** (`src/lib/audit.ts`):
   - Non-blocking `recordAuditEvent(...)` helper wired into auth, billing, credit grants, org changes, and admin actions.

### Phase 2: Unified Multi-Gateway Payment & MoR Layer
1. **Refactor `src/lib/payment/index.ts`**:
   - Remove CommonJS `require()`; use clean ESM imports/factory.
   - Extend `PaymentProviderName = "stripe" | "creem" | "polar" | "dodo"`.
   - Add `getSubscription(providerSubscriptionId)` to `PaymentProvider` interface for **canonical re-fetch webhook syncing**.
   - Add `resolvePaymentProvider({ requested, currency, locale })` smart router (e.g., honors explicit request, falls back to configured default or MoR for global/CN users).
2. **Add Polar.sh Provider** (`src/lib/payment/polar.ts` + `src/app/api/webhooks/polar/route.ts`):
   - Clean REST implementation against Polar API (checkout sessions, customer portal, subscription fetch/cancel, Standard Webhooks HMAC-SHA256 verification) — zero heavy SDK bloat!
3. **Add Dodo Payments Provider** (`src/lib/payment/dodo.ts` + `src/app/api/webhooks/dodo/route.ts`):
   - Clean REST implementation against Dodo Payments API (checkout, portal, subscription fetch/cancel, webhook signature verification).
4. **Canonical Re-fetch Sync** (`src/lib/payment/sync-subscription.ts`):
   - Shared idempotent sync function called by Stripe, Creem, Polar, and Dodo webhooks so out-of-order/duplicate events never corrupt plan state.
5. **Unit Tests**: Add tests for payment router, Polar/Dodo signature verification, and canonical sync guards.

### Phase 3: Multi-Tenant Organizations & Growth Engine
1. **Organizations Service & APIs**:
   - `src/lib/organizations.ts`: create org, list user orgs, invite member, accept invite, update role, RBAC guard (`requireOrgRole`).
   - API routes: `/api/organizations`, `/api/organizations/[orgId]/members`, `/api/organizations/[orgId]/invites`, `/api/organizations/invites/accept`.
   - Dashboard Workspace Switcher & Team Settings UI (`src/app/[locale]/(dashboard)/settings/team/page.tsx`).
2. **Referral / Affiliate Engine**:
   - `src/lib/growth/referrals.ts`: generate/fetch user referral code, track click/signup, award FIFO referral bonus credits idempotently on first signup or paid conversion.
   - API routes: `/api/referrals` (get code + stats), `/api/referrals/track`.
   - Dashboard Referral UI (`src/app/[locale]/(dashboard)/settings/referrals/page.tsx`) with copyable link & stats.
3. **Waitlist API & Component**:
   - `/api/waitlist` (POST with Zod validation, Turnstile check, rate limit, duplicate handling).
   - Reusable `WaitlistForm` landing component.

### Phase 4: 2026 AI Model Registry, Token-Weighted Metering & MCP Server
1. **Upgrade AI Model Registry & Token Metering** (`src/lib/ai/providers.ts`, `src/lib/ai/metering.ts`):
   - Update `availableModels` to current 2026 flagship & fast models across OpenAI, Anthropic, Google Gemini, DeepSeek, Groq, and OpenRouter (configurable via `site.config.ts`).
   - Add token-weighted credit calculation (`calculateTokenCredits(modelId, promptTokens, completionTokens)`) with min-charge floor and pre-check + post-settlement reconciliation, keeping backward compatibility with existing FIFO `credit-batch-planner.ts`.
2. **Built-in MCP Server (`/api/mcp/route.ts`)**:
   - Clean-room Streamable HTTP JSON-RPC 2.0 MCP endpoint authenticated via existing `api_key` Bearer token (`src/db/schema/api-keys.ts`).
   - Exposes standard MCP methods (`initialize`, `tools/list`, `tools/call`, `resources/list`, `resources/read`) with built-in SaaS tools:
     - `get_account_credits`: check remaining credit balance & active plan
     - `list_ai_models`: inspect available models & credit rates
     - `generate_completion`: run metered AI completion via the user's credit balance
     - `list_organizations`: inspect user's workspaces
   - Includes unit tests for MCP JSON-RPC dispatch & auth guards.

### Phase 5: GEO (Generative Engine Optimization) & Technical SEO
1. **`src/app/robots.ts`**: Explicitly welcome search & AI crawlers (`Googlebot`, `Bingbot`, `GPTBot`, `OAI-SearchBot`, `ClaudeBot`, `PerplexityBot`) on public/docs/blog routes while disallowing `/api/`, `/admin/`, `/dashboard/`, `/settings/`.
2. **`src/app/llms.txt/route.ts` & `src/app/llms-full.txt/route.ts`**:
   - Dynamically generated from `siteConfig`, docs, and blog posts in clean Markdown format so AI agents & LLM crawlers understand the product, pricing, API, and MCP endpoint immediately.
3. **JSON-LD Structured Data** (`src/components/seo/json-ld.tsx`):
   - Typed helpers for `SoftwareApplication`, `FAQPage`, `Article`, and `BreadcrumbList`, wired into landing, blog, and docs layouts.
4. **Programmatic SEO (pSEO) Scaffold**:
   - `src/config/pseo.config.ts` + `src/app/[locale]/(marketing)/use-cases/[slug]/page.tsx` with static params, dynamic metadata, JSON-LD, and inclusion in `sitemap.ts` & `llms.txt`.
5. **Fix `site.config.ts` & i18n**:
   - Update GitHub CTA to `https://github.com/yiancode/solosass-template`.
   - Add `en.json` and `zh.json` keys for all new modules (Team/Organizations, Referrals, Waitlist, Polar/Dodo billing, MCP API Keys).

### Phase 6: Multi-Target Deployment, Docs & Verification
1. **Deployment Configs**:
   - Add production multi-stage `Dockerfile` + `.dockerignore` for standalone VPS/Coolify/Fly.io deployment.
   - Add `wrangler.jsonc` template & `open-next.config.ts` scaffold + docs for Cloudflare Workers deployment.
   - Add `/api/health` readiness endpoint.
2. **Update `.env.example`, `README.md`, and `CLAUDE.md`**:
   - Document all new env vars (Polar, Dodo, Turnstile, Upstash Redis, MCP).
   - Update architecture docs and quickstart.
3. **Verification & Push**:
   - Run `pnpm lint` (Biome), `npx tsc --noEmit`, `pnpm test`, and `NODE_OPTIONS="--max-old-space-size=3072" pnpm build`.
   - Commit in clean, logical conventional commits and push to `origin` (`yiancode/solosass-template`).
