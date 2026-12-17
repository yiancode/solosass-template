# SoloSaaS

专为独立开发者和 AI 编程玩家打造的开箱即用 AI SaaS 模板。

## 功能特性

- **认证系统** - GitHub/Google/LinuxDo/微信扫码 + Email/Password（Better Auth）
- **支付网关** - Stripe、Creem、Polar、Dodo Payments 统一接口，按币种/语言自动路由；支持订阅、一次性购买、积分包，Stripe 支持微信/支付宝
- **积分系统** - FIFO 批次消耗，过期管理，按 Token 计费（先冻结、后结算）
- **AI 多模型** - OpenAI/Anthropic/Google/DeepSeek/Groq/Together/OpenRouter（Vercel AI SDK）
- **MCP 服务器** - `/api/mcp`，AI 智能体凭 API Key 调用你的产品
- **团队工作区** - 组织、成员邀请、owner/admin/member 角色
- **增长工具** - 推荐返利、候补名单（Waitlist）
- **SEO / GEO** - robots、sitemap、llms.txt、JSON-LD 结构化数据、可配置的应用场景页
- **安全** - 分布式限流（Upstash Redis 或 Postgres）、Cloudflare Turnstile、审计日志
- **国际化** - 中文/英文，next-intl
- **管理后台** - 用户管理、积分发放、兑换码、Webhook 日志
- **多平台部署** - Vercel、Docker、Cloudflare Workers
- **配置驱动** - 修改 `src/config/site.config.ts` 即可定制整个产品

## 技术栈

| 层次 | 选型 |
|---|---|
| 框架 | Next.js 15 (App Router) + React 19 + TypeScript |
| 样式 | Tailwind CSS 4 + shadcn/ui |
| 认证 | Better Auth |
| 数据库 | Drizzle ORM + PostgreSQL |
| 支付 | Stripe + Creem + Polar + Dodo Payments |
| AI | Vercel AI SDK（多模型）+ MCP |
| 邮件 | Resend |
| 国际化 | next-intl |

## 快速开始

### 1. 克隆仓库

```bash
git clone https://github.com/yiancode/solosass-template
cd solosass-template
```

### 2. 安装依赖

```bash
pnpm install
```

### 3. 配置环境变量

```bash
cp .env.example .env.local
```

编辑 `.env.local`，至少填写：
- `DATABASE_URL` - PostgreSQL 连接字符串（推荐用 [Neon](https://neon.tech/) 或 [Supabase](https://supabase.com/)）
- `BETTER_AUTH_SECRET` - 运行 `openssl rand -base64 32` 生成
- `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` - [创建 GitHub OAuth App](https://github.com/settings/applications/new)

生产环境中，`siteConfig.auth.enabledProviders` 里启用的每个 OAuth 提供商都必须配置密钥，用不到的请从列表中移除。

### 4. 初始化数据库

```bash
pnpm db:push
```

### 5. 启动开发服务器

```bash
pnpm dev
```

访问 [http://localhost:3000](http://localhost:3000)

## 目录结构

```
src/
├── app/                    # Next.js App Router
│   ├── (auth)/             # 认证页面（无 header）
│   ├── (marketing)/        # 落地页（含 header/footer）
│   ├── (dashboard)/        # 用户面板（需登录）
│   ├── (admin)/            # 管理后台（需 admin 角色）
│   └── api/                # API 路由
├── components/             # 组件
│   ├── ui/                 # shadcn/ui 基础组件
│   ├── landing/            # 落地页组件（配置驱动）
│   ├── auth/               # 认证相关组件
│   ├── ai/                 # AI 功能组件
│   └── shared/             # 共享组件
├── config/
│   ├── site.config.ts      # 全局配置（修改此文件定制产品）
│   └── pseo.config.ts      # 应用场景页（/use-cases）内容
├── db/
│   └── schema/             # Drizzle ORM Schema
├── lib/
│   ├── auth/               # Better Auth 配置
│   ├── ai/                 # 模型注册表、Token 计费、积分
│   ├── payment/            # 支付网关、路由、Webhook 与订阅同步
│   ├── mcp/                # MCP 协议与工具定义
│   ├── organizations/      # 团队工作区与权限
│   ├── growth/             # 推荐返利
│   └── security/           # Turnstile、请求工具
└── i18n/                   # 国际化
```

## 定制化

修改 `src/config/site.config.ts` 即可定制：

- 产品名称、描述、URL
- 落地页内容（hero、features、testimonials、FAQ）
- 定价方案
- 积分包
- AI 模型配置
- 认证提供商开关
- 社交链接

## 部署

首次部署和每次升级后都要同步数据库结构：在 `.env.local` 中填写目标数据库地址，然后运行 `pnpm db:push`。

### Vercel

1. Fork 此仓库并在 [Vercel](https://vercel.com) 中导入
2. 配置环境变量（包括 `CRON_SECRET`，定时任务依赖它）
3. 部署

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/yiancode/solosass-template)

### Docker（VPS / Coolify / Fly.io）

```bash
docker build --build-arg NEXT_PUBLIC_APP_URL=https://yourdomain.com -t solosass .
docker run -p 3000:3000 --env-file .env.production solosass
```

`NEXT_PUBLIC_*` 变量在构建时写入，其余密钥在启动时传入。`/api/health` 用于就绪检查。

### Cloudflare Workers

```bash
pnpm add -D @opennextjs/cloudflare wrangler
pnpm exec opennextjs-cloudflare build
pnpm exec opennextjs-cloudflare deploy
```

配置见 `wrangler.jsonc`，建议使用 Hyperdrive 连接数据库。此目标只提供模板，上线前请先在预览环境验证。

### 定时任务

只有 Vercel 会读取 `vercel.json` 中的定时任务。其他平台需要每天自行调用：

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://yourdomain.com/api/cron/subscription-credits
curl -H "Authorization: Bearer $CRON_SECRET" https://yourdomain.com/api/cron/expire-credits
```

## MCP 服务器

在 **设置 → API Keys** 创建密钥后，即可接入 MCP 客户端：

```bash
claude mcp add --transport http solosaas https://yourdomain.com/api/mcp \
  --header "Authorization: Bearer sk-..."
```

自定义工具见 [`content/docs/mcp-server.zh.mdx`](content/docs/mcp-server.zh.mdx)。

## 微信扫码登录配置

1. 申请[微信公众平台](https://mp.weixin.qq.com/)账号或[微信开放平台](https://open.weixin.qq.com/)应用
2. 配置网页授权域名
3. 填写 `WECHAT_APP_ID` 和 `WECHAT_APP_SECRET`

## LinuxDo OAuth 配置

1. 前往 [connect.linux.do](https://connect.linux.do) 创建应用
2. 回调 URL 设置为 `{YOUR_URL}/api/auth/callback/linuxdo`
3. 填写 `LINUXDO_CLIENT_ID` 和 `LINUXDO_CLIENT_SECRET`

## 支付配置

至少配置一个网关，未配置密钥的网关会被自动跳过。路由规则在 `siteConfig.payment` 中设置。

| 网关 | Webhook 地址 | 需要监听的事件 |
|---|---|---|
| Stripe | `/api/webhooks/stripe` | `checkout.session.completed`、`checkout.session.async_payment_succeeded`、`customer.subscription.*`、`invoice.paid` |
| Creem | `/api/webhooks/creem` | 全部 |
| Polar | `/api/webhooks/polar` | `order.paid`、`subscription.*` |
| Dodo Payments | `/api/webhooks/dodo` | `payment.succeeded`、`subscription.*` |

Creem、Polar 和 Dodo Payments 是 Merchant of Record，会代为处理全球 VAT 和销售税。

本地测试 Stripe：`stripe listen --forward-to localhost:3000/api/webhooks/stripe`

## 测试

```bash
pnpm lint && pnpm exec tsc --noEmit && pnpm test
# 需要数据库，请勿指向生产库
RUN_DB_INTEGRATION_TESTS=1 pnpm test:integration
```

## License

MIT
