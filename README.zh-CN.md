<div align="center">

# SoloSaaS

**面向 2026 的 Agent-Native、多 MoR 支付、GEO 就绪的开源 AI SaaS 出海底座**

基于 Next.js 15、React 19、Better Auth 与 Drizzle ORM 构建，内置多网关支付与智能路由（Stripe / Creem / Polar.sh / Dodo Payments）、鉴权 MCP Server、按 Token 计费的 FIFO 积分体系与开箱即用的 GEO / pSEO 引擎，助你几天内上线全球化 AI SaaS 产品。

<p>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Next.js-15.5-black?logo=next.js" alt="Next.js 15.5" />
  <img src="https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white" alt="TypeScript 5.7" />
  <img src="https://img.shields.io/badge/Better%20Auth-1.7-0F172A" alt="Better Auth" />
  <img src="https://img.shields.io/badge/Drizzle%20ORM-PostgreSQL-C5F74F?logo=drizzle&logoColor=black" alt="Drizzle ORM" />
</p>

<p>
  <a href="https://solo.ai80.vip"><strong>在线演示 Demo</strong></a> ·
  <a href="#5-分钟快速启动">快速启动</a> ·
  <a href="#系统架构">系统架构</a> ·
  <a href="#内置-mcp-服务器">MCP 服务器</a> ·
  <a href="./README.md"><strong>English</strong></a>
</p>

</div>

---

## 为什么选择 SoloSaaS（2026 升级版）？

市面上大量早期 SaaS 模板仍停留在 2023–2024 年的思路：单一支付绑定、写死旧模型、按次粗放扣费，对 AI Agent 生态和生成式搜索引擎优化（GEO）毫无支持。**SoloSaaS** 是一款采用 100% 洁净室设计、以 MIT 协议开源的新一代出海 SaaS 底座：

- **后 Lemon Squeezy 时代的多网关 & MoR 智能支付** — 一套抽象同时接入 **Stripe**、**Creem**、**Polar.sh** 与 **Dodo Payments**，支持按币种/地区自动路由；MoR 代收全球 VAT/销售税；Webhook 采用 **Canonical Re-fetch（收到回调后回查网关权威状态再原子入库）** 彻底消除乱序与重复通知风险，配合 **FIFO 批次过期积分**，账务清晰可审计。
- **Agent-Native 内置 MCP Server（`/api/mcp`）** — 原生提供 Streamable HTTP JSON-RPC 2.0 协议端点（同时兼容 `2026-07-28` 与 `2025-11-25` 规范），用户生成 API Key 即可让 Claude Code、Cursor 等外部 Agent 直接调用你的产品能力并实时扣减积分。
- **2026 多厂商 AI 注册表 & Token 精准计费** — 基于 Vercel AI SDK v4 接入 OpenAI、Anthropic、Google、DeepSeek、Groq、OpenRouter 及任意 OpenAI 兼容接口，默认按输入/输出 Token 加权计费，杜绝被长上下文刷爆成本。
- **开箱即用的 GEO 与技术 SEO** — 动态生成 `/llms.txt` 与 `/llms-full.txt`、AI 爬虫友好的 `/robots.txt`、多语言 `/sitemap.xml`、JSON-LD 结构化数据、Velite MDX 博客/文档，以及 `/use-cases/[slug]` 程序化 SEO（pSEO）落地页框架。
- **多租户协作、裂变增长与生产级防护** — 内置 Workspaces 多租户组织（RBAC 角色 + 邮件邀请）、Referral 推荐返佣与积分奖励、Waitlist 留资、Cloudflare Turnstile 人机验证、分布式限流（Upstash REST + PostgreSQL 原子计数双栈）与操作审计日志。
- **多目标部署，告别平台锁定** — 同时提供多阶段 `Dockerfile`、Cloudflare Workers（`wrangler.jsonc` + `open-next.config.ts`）、VPS / PM2（`ecosystem.config.js`）、Vercel（`vercel.json`）以及 `/api/health` 健康探针。

---

## 系统架构

```mermaid
flowchart TB
    subgraph Clients["客户端与外部 AI Agent"]
        Browser["Web 应用（中/英双语）<br/>Next.js 15 + React 19"]
        Agent["AI Agents（Claude Code / Cursor）<br/>Streamable HTTP JSON-RPC 2.0"]
        Crawler["搜索引擎与 AI 爬虫<br/>/llms.txt · /sitemap.xml · JSON-LD"]
    end

    subgraph Edge["Next.js App Router + 安全边缘层"]
        MW["next-intl 多语言路由 · Cloudflare Turnstile · 分布式限流<br/>（Upstash REST + PostgreSQL 原子计数降级）"]
    end

    subgraph Domains["核心领域模块"]
        Auth["认证与多租户组织<br/>Better Auth · OAuth · 微信扫码<br/>Workspaces · RBAC · 审计日志"]
        Billing["统一支付与 MoR 智能路由<br/>Stripe · Creem · Polar · Dodo<br/>Canonical Re-fetch · FIFO 积分"]
        AI["AI 运行时与 MCP Server (/api/mcp)<br/>Vercel AI SDK · Token 加权计费<br/>API Key 鉴权 · 内置工具集"]
        Growth["增长与 GEO 引擎<br/>Referral 返佣 · Waitlist · 优惠券<br/>Velite MDX · /use-cases/[slug]"]
    end

    subgraph Infra["数据与外部基础设施"]
        PG[("PostgreSQL + Drizzle ORM<br/>26 张核心业务表")]
        R2[("Cloudflare R2<br/>文件与头像存储")]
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

## 核心模块与技术栈一览

| 领域 | 技术实现 | 核心目录 / 路由 |
|---|---|---|
| **框架与界面** | Next.js 15.5 (App Router, Turbopack), React 19, Tailwind CSS 4, shadcn/ui + Radix UI, Biome 2 | `src/app/`, `src/components/` |
| **数据库与 ORM** | PostgreSQL + Drizzle ORM 0.45（26 张业务表） | `src/db/schema/`, `drizzle.config.ts` |
| **身份认证** | Better Auth 1.7（邮箱密码、GitHub、Google、LinuxDo OAuth、微信扫码、Admin 插件） | `src/lib/auth/`, `src/app/api/auth/` |
| **多租户组织** | Workspaces 工作区、RBAC 权限（`owner` / `admin` / `member`）、成员邮件邀请 | `src/lib/organizations/`, `src/app/api/organizations/` |
| **多网关支付** | Stripe、Creem、Polar.sh、Dodo Payments，支持币种路由与 Canonical Re-fetch Webhook | `src/lib/payment/`, `src/app/api/webhooks/` |
| **积分与优惠券** | FIFO 批次过期积分、原子扣减、兑换码系统、定时发放与过期任务 | `src/lib/ai/credits.ts`, `src/app/api/cron/` |
| **AI 与 MCP** | Vercel AI SDK v4、多厂商模型注册表、Token 加权计量、Streamable HTTP MCP | `src/lib/ai/`, `src/lib/mcp/`, `src/app/api/mcp/` |
| **增长与安全** | Referral 裂变返佣、Waitlist 留资、Turnstile 防刷、分布式限流、审计日志 | `src/lib/growth/`, `src/lib/security/`, `src/lib/rate-limit/` |
| **GEO / SEO / 内容** | `/llms.txt`、`/llms-full.txt`、`robots.ts`、`sitemap.ts`、pSEO `/use-cases/[slug]`、Velite MDX、`next-intl` | `src/config/pseo.config.ts`, `content/` |
| **存储、邮件与统计** | Cloudflare R2、Resend + React Email、PostHog、Plausible | `src/mail/`, `src/app/api/upload/` |

---

## 5 分钟快速启动

### 环境要求

- **Node.js 22+** 与 **pnpm 10+**
- **PostgreSQL 15+**（本地、Docker、Neon、Supabase 或 Railway 均可）

### 1. 克隆并安装依赖

```bash
git clone https://github.com/yiancode/solosass-template.git
cd solosass-template
pnpm install
```

### 2. 配置环境变量

```bash
cp .env.example .env.local
```

最小启动配置只需 4 个环境变量：

```env
NEXT_PUBLIC_APP_URL="http://localhost:3000"
DATABASE_URL="postgresql://user:password@localhost:5432/solosass"
BETTER_AUTH_SECRET="替换为至少32位随机密钥"
CRON_SECRET="替换为定时任务鉴权密钥"
```

> **零阻力开箱体验：** 未填写密钥的 OAuth 登录方式与支付网关会自动跳过，不会导致启动或接口报错；未配置 `RESEND_API_KEY` 时支持免邮箱验证直接注册登录，配置 `RESEND_API_KEY` 后自动开启邮件验证。

### 3. 同步表结构并启动

```bash
pnpm db:push
pnpm dev
```

浏览器访问 [http://localhost:3000](http://localhost:3000) 即可体验！

---

## 内置 MCP 服务器

在 **设置 → API Keys**（`/settings/api-keys`）创建密钥后，即可将你的 SaaS 一键接入 Claude Code、Cursor 等 MCP 客户端：

```bash
claude mcp add --transport http solosaas https://your-domain.com/api/mcp \
  --header "Authorization: Bearer sk-..."
```

内置工具（定义于 `src/lib/mcp/server.ts`）：
- `get_account_credits` — 查询当前认证用户的实时积分余额
- `list_ai_models` — 获取已启用的 AI 模型列表与预估积分消耗
- `generate_completion` — 调用 AI 模型生成内容并按实际 Token 消耗扣除 FIFO 积分

---

## 多网关支付与 Webhook 配置

在 `.env.local` 中配置任意一个或多个支付网关，并在 `src/config/site.config.ts` 调整路由规则：

| 支付网关 | 类型 | Webhook 地址 | 需订阅事件 |
|---|---|---|---|
| **Stripe** | 直连支付网关 | `/api/webhooks/stripe` | `checkout.session.completed`、`checkout.session.async_payment_succeeded`、`customer.subscription.*`、`invoice.paid` |
| **Creem** | Merchant of Record | `/api/webhooks/creem` | 全部结账与订阅事件 |
| **Polar.sh** | 开源 MoR | `/api/webhooks/polar` | `order.paid`、`subscription.*` |
| **Dodo Payments** | Merchant of Record | `/api/webhooks/dodo` | `payment.succeeded`、`subscription.*` |

> Creem、Polar.sh 与 Dodo Payments 均为 Merchant of Record（MoR），无需注册海外主体即可合规代收全球 VAT 与销售税。

---

## 多目标部署

1. **Docker 自托管**：`docker build -t solosaas . && docker run -p 3000:3000 --env-file .env.local solosaas`
2. **Cloudflare Workers**：仓库内置 `wrangler.jsonc` 与 `open-next.config.ts`
3. **VPS / PM2**：执行 `pnpm build` 构建 standalone 产物并通过 `ecosystem.config.js` 守护运行
4. **Vercel**：直接导入仓库即可，`vercel.json` 已配置每日定时任务

> **非 Vercel 平台定时任务：** 请每天定时带上 `Authorization: Bearer $CRON_SECRET` 请求 `/api/cron/subscription-credits` 与 `/api/cron/expire-credits`。健康检查探针位于 `GET /api/health`。

---

## 质量校验与测试

```bash
pnpm lint                       # Biome 代码规范检查
pnpm exec tsc --noEmit          # TypeScript 严格类型检查
pnpm test                       # 单元测试（支付路由、FIFO 积分、MCP、Token 计量等）
RUN_DB_INTEGRATION_TESTS=1 pnpm test:integration  # 真实 PostgreSQL 集成测试（切勿指向生产库）
```

---

## 开源共建与许可

欢迎提交 Issue、Pull Request 或参与 GitHub Discussions！如果这个项目帮到了你，欢迎点一个 ⭐ Star。

本项目基于 **[MIT License](./LICENSE)** 开源。

