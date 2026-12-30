<div align="center">

[English](./README.md) | **简体中文**

[![SoloSaaS — 开源 Next.js AI SaaS 模板](docs/social-preview.png)](https://solo.ai80.vip/zh)

# SoloSaaS

**面向独立开发者的 Agent-Native AI SaaS 开源模板 · 2026 版**

四家支付网关共用一套接口，内置让用户的 AI Agent 直接调用的 MCP 服务器，<br/>
按 Token 计费的积分体系和 GEO 开箱即用。一套 Next.js 15 代码，MIT 协议开源。

[![License: MIT](https://img.shields.io/badge/license-MIT-16a34a)](./LICENSE)
[![Next.js 15](https://img.shields.io/badge/Next.js-15.5-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Better Auth](https://img.shields.io/badge/Better_Auth-1.7-1f2937)](https://www.better-auth.com)
[![Drizzle ORM](https://img.shields.io/badge/Drizzle_ORM-0.45-C5F74F?logo=drizzle&logoColor=black)](https://orm.drizzle.team)
[![MCP](https://img.shields.io/badge/MCP-Streamable_HTTP-6d28d9)](https://modelcontextprotocol.io)

[**在线演示**](https://solo.ai80.vip) · [快速开始](#快速开始) · [系统架构](#系统架构) · [MCP 服务器](#mcp-服务器) · [部署](#部署)

<a href="./public/landing/solosaas-demo-1080p.mp4">
  <img src="./docs/demo/solosaas-demo.gif" alt="SoloSaaS 产品演示" width="960" />
</a>

[观看完整 1080p 演示视频（48 秒）](./public/landing/solosaas-demo-1080p.mp4)

</div>

---

## 为什么选 SoloSaaS

市面上的 SaaS 模板大多还默认“只接一家支付、按消息条数扣费、访客都是人”。SoloSaaS 按 2026 年底 AI 产品真正的卖法来设计：

- **后 Lemon Squeezy 时代的多 MoR 支付。** Stripe 加上三家 MoR（Merchant of Record，代收商）Creem、Polar 和 Dodo Payments，统一实现同一个 `PaymentProvider` 接口。用户走哪家网关是配置说了算，不用改代码：`siteConfig.payment` 可以按币种、按语言指定网关，再配一个默认网关和兜底顺序。默认配置下，人民币订单走 Stripe，支持微信支付和支付宝。
- **Canonical Re-fetch Webhook。** Webhook 只被当作“有东西变了”的信号。每次回调先验签，再在 `webhook_event` 表里去重，然后调用网关 API 重新拉取订阅的最新状态，最后才写库。重复、延迟、乱序的回调都会收敛到同一行数据；积分发放以支付单为幂等键，网关重试也不会重复到账。
- **Agent-Native：内置 MCP 服务器。** `POST /api/mcp` 走 Streamable HTTP，支持 MCP `2026-07-28`，并通过 `initialize` 握手兼容 `2025-11-25`、`2025-06-18` 和 `2025-03-26`。用户在设置页生成 API Key，就能把 Claude Code、Cursor 或任意 MCP 客户端接到自己的账户：查余额、列出模型和工作区、调用模型生成内容，计费规则和网页端完全一致。
- **按 Token 加权的 FIFO 积分。** 每次请求的费用 = 实际输入、输出 Token × 模型官方单价 × 你设定的加价倍率，再按单个积分的价值折算。调用前按最坏情况冻结，调用后按实际用量结算，没用完的积分退回原来的批次。批次按到期时间先后消耗，购买、订阅赠送、注册礼包各自何时过期一目了然。
- **原生 GEO 与 pSEO。** `/llms.txt` 和 `/llms-full.txt` 根据文档、应用场景页和定价自动生成；`robots.txt` 明确放行 GPTBot、ClaudeBot、PerplexityBot 等 AI 爬虫；JSON-LD 结构化数据、多语言 sitemap、RSS，以及由配置驱动的 `/use-cases/[slug]` 场景页都已内置。
- **多租户工作区与 RBAC。** 组织支持 `owner`、`admin`、`member` 三级角色和邮件邀请，订阅可以以工作区的名义购买。所有角色规则集中在纯函数模块 `lib/organizations/policy.ts` 里，API 和前端共用一套判断。
- **想部署在哪就部署在哪。** 自带含健康检查的多阶段 Dockerfile、VPS + PM2 方案、配好定时任务的 `vercel.json`，以及 Cloudflare Workers 的 OpenNext 配置。

## 系统架构

```mermaid
flowchart LR
    subgraph clients["客户端与 Agent"]
        crawlers["搜索引擎与 AI 爬虫<br/>GPTBot · ClaudeBot"]
        web["Web 应用<br/>中文 · English"]
        agents["Claude Code · Cursor<br/>任意 MCP 客户端"]
    end

    subgraph app["Next.js 15 App Router"]
        intl["next-intl 中间件<br/>多语言路由"]
        auth["Better Auth<br/>OAuth · 微信扫码<br/>邮箱 · 管理员"]
        guards["安全层<br/>API Key · Turnstile<br/>限流 · 审计日志"]
    end

    subgraph engines["核心引擎"]
        geo["GEO 与 pSEO<br/>llms.txt · sitemap<br/>JSON-LD · 场景页"]
        pay["多 MoR 支付路由<br/>Canonical Re-fetch<br/>Webhook"]
        ai["Vercel AI SDK v4<br/>按 Token 加权<br/>FIFO 积分"]
        mcp["MCP 服务器<br/>POST /api/mcp<br/>4 个工具 · 3 个资源"]
    end

    subgraph data["数据与服务"]
        mail["Resend<br/>邮件"]
        gateways["Stripe · Creem<br/>Polar · Dodo"]
        llms["OpenAI · Anthropic<br/>Google · DeepSeek<br/>Groq · OpenRouter"]
        pg[("PostgreSQL<br/>Drizzle ORM<br/>26 张表")]
        r2[("Cloudflare R2<br/>文件上传")]
    end

    crawlers --> intl
    web --> intl
    web --> auth
    agents -- "Bearer API Key" --> guards
    intl --> geo
    auth --> pay
    auth --> ai
    guards --> mcp
    pay --> mail
    pay <-- "验签后回查" --> gateways
    pay --> pg
    ai --> pg
    ai --> llms
    mcp --> pg
```

页面请求经过 next-intl 中间件；API 路由各自鉴权：Better Auth 会话、MCP 用的 API Key、Webhook 签名，或定时任务用的 `CRON_SECRET`。业务代码只调用 `src/lib` 里的引擎，从不直接对接支付网关或模型厂商。上传的文件和头像存到 R2，验证邮件、支付回执和邀请邮件由 Resend 发送。

## 功能一览

| 模块 | 包含内容 | 代码位置 |
|---|---|---|
| **认证** | Better Auth：邮箱密码登录（配置 Resend 后自动开启邮箱验证）、GitHub、Google、LinuxDo、微信扫码登录，以及负责角色和封禁的管理员插件 | `src/lib/auth/`、`src/app/api/wechat/` |
| **支付** | 月付、年付订阅，一次性积分包，网关自带的客户门户，以工作区名义下单 | `src/lib/payment/` |
| **积分** | 带过期时间的 FIFO 批次，AI 调用先冻结后结算，兑换码，处理续费和过期的每日定时任务 | `src/lib/ai/credits.ts`、`src/app/api/cron/` |
| **AI** | 保存历史记录的聊天、图片生成、内置 14 个模型及单价的模型注册表、按 Token 计费 | `src/lib/ai/`、`src/app/api/ai/` |
| **MCP 服务器** | 4 个工具、3 个资源，基于 Streamable HTTP，按用户发放 API Key 鉴权 | `src/lib/mcp/`、`src/app/api/mcp/` |
| **工作区** | 组织，`owner` / `admin` / `member` 角色，7 天内有效的邮件邀请 | `src/lib/organizations/` |
| **增长** | 推荐返利（推荐人得 100 积分，新用户得 50 积分，并记录 20% 佣金），带 Cloudflare Turnstile 人机验证的候补名单 | `src/lib/growth/`、`src/app/api/waitlist/` |
| **GEO、SEO 与内容** | `/llms.txt`、`/llms-full.txt`、`robots.txt`、`sitemap.xml`、`feed.xml`、JSON-LD，Velite MDX 博客和文档，3 个示例场景页 | `src/config/pseo.config.ts`、`content/` |
| **管理后台** | 收入与 AI 用量概览，用户管理及单个用户的积分明细，兑换码管理，Webhook 日志 | `src/app/[locale]/(admin)/` |
| **平台能力** | 基于 Upstash Redis 或 Postgres 的限流、审计日志、API Key、站内通知、`/api/health` | `src/lib/rate-limit.ts`、`src/lib/audit.ts` |
| **邮件与文件** | Resend 加 6 个 React Email 模板，上传文件和头像存放在 Cloudflare R2 | `src/mail/`、`src/lib/storage/` |
| **界面与国际化** | Tailwind CSS 4、shadcn/ui、深色模式，next-intl 中英双语，PostHog 与 Plausible 统计 | `src/components/`、`src/i18n/` |

## 支付网关

只接一家可以，四家全接也可以。没有配置密钥，或者没给当前商品配置价格的网关，路由会自动跳过。

| 网关 | 类型 | 密钥 | Webhook 地址 | 签名方式 | 需要推送的事件 | 测试模式 |
|---|---|---|---|---|---|---|
| **Stripe** | 支付处理商 | `STRIPE_SECRET_KEY`、`STRIPE_WEBHOOK_SECRET` | `/api/webhooks/stripe` | `stripe-signature`（Stripe SDK） | `checkout.session.completed`、`checkout.session.async_payment_succeeded`、`customer.subscription.*`、`invoice.paid` | `sk_test_` 开头的密钥 |
| **Creem** | MoR | `CREEM_API_KEY`、`CREEM_WEBHOOK_SECRET` | `/api/webhooks/creem` | `creem-signature`（HMAC-SHA256） | 全部 | `creem_test_` 开头的密钥 |
| **Polar** | MoR | `POLAR_ACCESS_TOKEN`、`POLAR_WEBHOOK_SECRET` | `/api/webhooks/polar` | Standard Webhooks | `order.paid`、`subscription.*` | `POLAR_SERVER=sandbox` |
| **Dodo Payments** | MoR | `DODO_PAYMENTS_API_KEY`、`DODO_PAYMENTS_WEBHOOK_KEY` | `/api/webhooks/dodo` | Standard Webhooks | `payment.succeeded`、`subscription.*` | `DODO_PAYMENTS_ENVIRONMENT=test_mode` |

每家网关还要为 Pro 套餐（月付、年付）和三个积分包配置产品或价格 ID，例如 `STRIPE_PRO_MONTHLY_PRICE_ID`、`POLAR_CREDITS_500_PRODUCT_ID`，完整列表见 [`.env.example`](./.env.example)。

**网关怎么选**（`src/lib/payment/router.ts`）：用户明确指定的网关，要么就用它，要么直接拒绝，绝不会悄悄换成别家；没有指定时，按“币种 → 语言 → 默认网关 → 兜底顺序”挑第一个可用的。默认配置如下：

```ts
payment: {
  defaultProvider: "stripe",
  byCurrency: { cny: "stripe" }, // 微信支付、支付宝
  byLocale: {},
  fallbackOrder: ["polar", "dodo", "creem", "stripe"], // MoR 优先
},
```

新增网关只需实现 `src/lib/payment/types.ts` 中的 `PaymentProvider` 接口。不要相信 Webhook 里带的订阅状态，统一调用 `syncSubscription`，它会回查网关。

## 快速开始

需要 Node.js 22、pnpm 10，以及一个 PostgreSQL 数据库（本地、Docker、Neon、Supabase 都行）。

```bash
git clone https://github.com/yiancode/solosass-template.git
cd solosass-template
pnpm install
cp .env.example .env.local
```

编辑 `.env.local`，本地跑起来只需要这四项：

```env
NEXT_PUBLIC_APP_URL=http://localhost:3000
DATABASE_URL=postgresql://user:password@localhost:5432/solosass
BETTER_AUTH_SECRET=   # openssl rand -base64 32
CRON_SECRET=          # 任意随机字符串
```

> [!IMPORTANT]
> `.env.example` 里有不少占位值，比如 `RESEND_API_KEY=re_...`、`STRIPE_SECRET_KEY=sk_test_...`。只要值不为空就会被当作“已配置”，所以还没开通的服务，请把对应的值清空。不配 `RESEND_API_KEY` 时，邮箱注册不需要验证即可登录。

建表并启动开发服务器：

```bash
pnpm db:push
pnpm dev
```

打开 <http://localhost:3000> 注册账号。想进入管理后台，把自己的账号设为管理员：

```sql
UPDATE "user" SET role = 'admin' WHERE email = 'you@example.com';
```

配一个 AI 密钥（例如 `OPENAI_API_KEY`）就能用聊天功能，`siteConfig.ai.enabledModels` 里只保留已配置密钥的厂商的模型。产品文案、套餐、积分包、支付路由和 AI 定价都集中在 [`src/config/site.config.ts`（含 `siteConfig.features` 开关，可按需关闭 AI 对话、AI 绘图与 MCP）](./src/config/site.config.ts)。

## MCP 服务器

每个用户都能把自己的 AI Agent 接入自己的账户。先在 **设置 → API Keys**（`/settings/api-keys`）生成密钥。密钥格式是 `sk-` 加 64 位十六进制字符，数据库只保存它的 SHA-256 哈希和一个用于展示的短前缀。

接入 Claude Code：

```bash
claude mcp add --transport http solosaas https://your-domain.com/api/mcp \
  --header "Authorization: Bearer sk-your-api-key"
```

本地开发时，把地址换成 `http://localhost:3000/api/mcp`。其他支持 Streamable HTTP 和自定义 `Authorization` 请求头的 MCP 客户端，接法相同。

| 工具 | 说明 |
|---|---|
| `get_account_credits` | 当前积分余额 |
| `list_ai_models` | 已启用的模型，以及每条消息的预估积分 |
| `generate_completion` | 调用模型生成内容，按 Token 计费，每分钟最多 20 次 |
| `list_organizations` | 用户所在的工作区及其角色 |

| 资源 | 说明 |
|---|---|
| `solosaas://account` | 余额与工作区 |
| `solosaas://models` | 模型及其积分价格 |
| `solosaas://plans` | 订阅套餐与积分包 |

该端点无状态，直接返回 JSON，所以 Serverless 平台上也能跑。带外部 `Origin` 请求头的请求会被拒绝（防 DNS 重绑定），请求体上限 1 MB。在命令行里验证密钥：

```bash
curl -s https://your-domain.com/api/mcp \
  -H "Authorization: Bearer $SOLOSAAS_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

在 `src/lib/mcp/server.ts` 里添加自己的工具：一个 Zod schema 加一个处理函数就是一个工具。

## 环境变量

完整列表和注释见 [`.env.example`](./.env.example)。

| 分组 | 变量 | 何时需要 |
|---|---|---|
| 应用 | `NEXT_PUBLIC_APP_URL` | 必填，构建时写入产物 |
| 数据库 | `DATABASE_URL` | 必填 |
| 认证 | `BETTER_AUTH_SECRET` | 必填，生产环境缺失会直接报错 |
| 定时任务 | `CRON_SECRET` | 每日积分任务需要；未设置时这些接口拒绝所有请求 |
| OAuth | `GITHUB_CLIENT_ID/SECRET`、`GOOGLE_CLIENT_ID/SECRET`、`LINUXDO_CLIENT_ID/SECRET` | `siteConfig.auth.enabledProviders` 中启用的登录方式都要配 |
| 微信 | `WECHAT_APP_ID`、`WECHAT_APP_SECRET` | 使用微信扫码登录时 |
| 支付 | `STRIPE_*`、`CREEM_*`、`POLAR_*`、`DODO_*` | 至少配一家才能收款 |
| AI | `OPENAI_API_KEY`、`ANTHROPIC_API_KEY`、`GOOGLE_AI_API_KEY`、`DEEPSEEK_API_KEY`、`GROQ_API_KEY`、`OPENROUTER_API_KEY`、`TOGETHER_AI_API_KEY` | 按启用的模型配置 |
| 邮件 | `RESEND_API_KEY`、`RESEND_FROM` | 邮箱验证、找回密码、支付回执、邀请邮件 |
| 存储 | `R2_ACCOUNT_ID`、`R2_ACCESS_KEY_ID`、`R2_SECRET_ACCESS_KEY`、`R2_BUCKET`、`R2_PUBLIC_URL` | 文件上传和头像 |
| 防滥用 | `NEXT_PUBLIC_TURNSTILE_SITE_KEY`、`TURNSTILE_SECRET_KEY`、`UPSTASH_REDIS_REST_URL`、`UPSTASH_REDIS_REST_TOKEN` | 可选；不配 Upstash 时限流计数存在 Postgres |
| 统计 | `NEXT_PUBLIC_POSTHOG_KEY`、`NEXT_PUBLIC_POSTHOG_HOST`、`NEXT_PUBLIC_PLAUSIBLE_DOMAIN` | 可选 |

## 部署

`next.config.ts` 使用 standalone 输出，同一份构建产物可以跑在下面任一平台上。

| 平台 | 相关文件 | 命令 | 说明 |
|---|---|---|---|
| **Vercel** | `vercel.json` | 导入仓库，配置环境变量，部署 | 自动注册定时任务（UTC 00:00 和 01:00） |
| **Docker** | `Dockerfile` | `docker build --build-arg NEXT_PUBLIC_APP_URL=https://yourdomain.com -t solosass .`<br/>`docker run -p 3000:3000 --env-file .env.production solosass` | 基于 Node 22 Alpine，以非 root 用户运行，`HEALTHCHECK` 探测 `/api/health?strict=1`。`NEXT_PUBLIC_*` 用构建参数传入，密钥在运行时传入 |
| **VPS + PM2** | `ecosystem.config.js`、`deploy.sh` | `pnpm build`，把 `.next/standalone`、`.next/static` 和 `public` 拷到服务器，再执行 `pm2 start ecosystem.config.js` | 两个文件都指向演示站服务器，使用前先改 `cwd`、日志路径和 SSH 目标 |
| **Cloudflare Workers** | `wrangler.jsonc`、`open-next.config.ts` | `pnpm add -D @opennextjs/cloudflare wrangler`<br/>`pnpm exec opennextjs-cloudflare build`<br/>`pnpm exec opennextjs-cloudflare deploy` | 用 `wrangler secret put` 设置密钥；数据库走 Hyperdrive 并关闭缓存；尚未在生产环境验证 |

不在 Vercel 上时，用任意调度器每天调用一次这两个定时任务：

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://yourdomain.com/api/cron/subscription-credits
curl -H "Authorization: Bearer $CRON_SECRET" https://yourdomain.com/api/cron/expire-credits
```

发布新版本前，先对生产库执行 `pnpm db:push`。`GET /api/health` 能连上数据库时返回 `200`，连不上返回 `503`。更多细节见 [`content/docs/deployment.zh.mdx`](./content/docs/deployment.zh.mdx)。

## 本地开发

```bash
pnpm dev                    # Velite 监听 + Next.js（Turbopack）
pnpm lint                   # Biome 检查
pnpm typecheck              # Velite + 类型检查
pnpm test                   # 单元测试
pnpm db:generate            # 生成 Drizzle 迁移
pnpm db:studio              # 浏览数据库
pnpm email                  # 在 3333 端口预览邮件模板

# 集成测试需要真实数据库，千万不要指向生产库
RUN_DB_INTEGRATION_TESTS=1 pnpm test:integration
```

```text
src/
├── app/[locale]/        页面：(marketing)、(auth)、(dashboard)、(admin)
├── app/api/             路由处理：payment、webhooks、ai、mcp、cron 等
├── config/              site.config.ts（产品配置）、pseo.config.ts（场景页）
├── db/schema/           Drizzle schema，共 26 张表
├── lib/payment/         网关、路由、Webhook 处理、订阅同步
├── lib/ai/              模型注册表、厂商接入、计量、积分
├── lib/mcp/             MCP 协议、HTTP 传输、工具与资源
├── lib/organizations/   工作区与角色策略
└── i18n/locales/        en.json、zh.json
```

**已知限制：** 通过微信扫码注册的用户不计入推荐归因；推荐佣金只记录，不会自动打款；Cloudflare Workers 部署尚未在真实环境中验证。

## 开源协议

[MIT](./LICENSE) © 2026 yiancode。可以商用，可以 fork，拿去上线吧。

<div align="center">

[回到顶部](#solosaas) · [English](./README.md)

</div>
