# SoloSaaS - 项目上下文

> 每次开新对话窗口请先读此文件，再开始开发。

## 项目简介

**SoloSaaS** 是一个面向独立开发者的开箱即用 AI SaaS Next.js 模板，核心功能：
- 认证（Better Auth）：GitHub/Google/LinuxDo/微信扫码 + Email/Password
- 支付：Stripe + Creem + Polar + Dodo Payments（订阅 + 积分包，统一接口 + 智能路由）
- 积分系统：FIFO 批次消耗 + 过期管理 + 按 Token 计费
- AI 多模型：Vercel AI SDK（OpenAI/Anthropic/Google/DeepSeek/Groq/OpenRouter）
- MCP 服务器：`/api/mcp`，使用 API Key 认证
- 团队工作区、推荐返利、候补名单
- 国际化：next-intl（中/英）
- 管理后台：用户管理、积分发放、使用统计

## 技术栈

| 层次 | 选型 |
|------|------|
| 框架 | Next.js 15 App Router + React 19 + TypeScript |
| 样式 | Tailwind CSS 4 + shadcn/ui |
| 认证 | Better Auth |
| 数据库 | Drizzle ORM + PostgreSQL (Neon) |
| 支付 | Stripe + Creem + Polar + Dodo Payments |
| AI | Vercel AI SDK |
| 邮件 | Resend |
| 存储 | Cloudflare R2 |
| 限流 | Upstash Redis（可选）/ Postgres |
| 部署 | Vercel / Docker / Cloudflare Workers（模板） |
| 国际化 | next-intl |

## 目录结构关键路径

```
src/
├── app/[locale]/
│   ├── (admin)/admin/          # 管理后台
│   ├── (auth)/                 # 登录/注册页
│   ├── (dashboard)/            # 用户面板
│   └── (marketing)/            # 落地页
├── app/api/                    # API 路由
├── components/                 # UI 组件
├── components/seo/json-ld.tsx  # 结构化数据组件
├── config/site.config.ts       # 全局配置（改这里定制产品）
├── config/pseo.config.ts       # 应用场景页内容（自动进入 sitemap 和 llms.txt）
├── db/schema/                  # Drizzle ORM Schema
├── lib/ai/models.ts            # 模型注册表与价格
├── lib/ai/metering.ts          # Token → 积分换算
├── lib/ai/credits.ts           # 积分核心逻辑
├── lib/payment/                # 网关、路由、Webhook、订阅同步
├── lib/mcp/server.ts           # MCP 工具与资源
├── lib/organizations/          # 工作区与权限策略
├── lib/growth/                 # 推荐返利
├── lib/rate-limit.ts           # 分布式限流
├── lib/audit.ts                # 审计日志
├── lib/auth/index.ts           # Better Auth 配置
└── i18n/locales/               # 翻译文件（en.json / zh.json）
```

## 当前开发状态

P0 + P1 + P2 及 2026 架构升级全部完成，产品功能完整。升级方案见 `docs/UPGRADE_PLAN_2026.md`。

### ✅ 已完成（含本次更新）
- 认证系统（含微信扫码登录）
- 积分 FIFO 系统
- Stripe Webhook + 订阅积分 Cron
- AI Chat + 图片生成 + 积分扣费
- **AI 聊天历史持久化**（会话列表侧边栏 + 对话记录持久化）
- 管理后台（Overview + 用户管理 + **收入概览 + AI趋势图 + 积分明细页**）
- 落地页（Hero/Features/Pricing/FAQ）
- **定价页年付/月付切换**（直接 Checkout + 节省百分比动态计算）
- **支付通道全面修复**（Creem provider param / Billing 页 i18n）
- **Settings 增强**（头像上传到 R2 / 修改密码 / 删除账户）
- 国际化框架（中/英，所有页面全面 i18n）
- 文件上传（R2）、邮件（Resend）
- **邮件通知**（欢迎邮件 / 购买成功回执 / 订阅取消通知，Stripe + Creem 双通道）
- **Analytics 接入**（PostHog 用户识别 + Plausible 页面统计，配置 env 即启用）
- **错误页面优化**（500 页显示 error digest / 404 页含快速导航链接）
- **Blog/Docs 示例内容**（部署指南 + 积分系统深度解析，中英双语）

### ✅ 2026 架构升级（2026-12-17）
- 组织 / 推荐 / 候补名单 / 审计 / 限流 Schema，分布式限流，Turnstile
- 四网关统一支付层：Webhook 只作为触发信号，以网关 API 返回的状态为准
- 模型注册表 + Token 计费（先冻结、后结算）+ MCP 服务器
- robots / llms.txt / JSON-LD / 应用场景页
- Docker、Cloudflare Workers 模板、`/api/health`

已知限制：微信扫码注册不计入推荐归因；推荐佣金只记录，不自动打款；Workers 部署尚未在真实环境验证。

### ❌ 待完成

详细任务列表见：**`docs/todo-development-plan.md`**

快速摘要（按优先级）：

**P0（必须先做）**
- [x] Creem 结账写死 Stripe 修复 ✅ 2026-03-26
- [x] 定价页年付/月付切换 state 实现 ✅ 2026-03-26
- [x] Billing 页面 i18n 补全 ✅ 2026-03-26

**P1（重要体验）**
- [x] AI 聊天历史持久化 ✅ 2026-03-26
- [x] Settings：修改密码 / 头像上传 / 删除账户 ✅ 2026-03-26
- [x] Admin：用户积分明细页 / 收入概览 / 使用图表 ✅ 2026-03-26
- [x] Admin i18n 硬编码修复 ✅ 2026-03-26

**P2（产品完善）**
- [x] 邮件通知（欢迎/购买成功/订阅取消）✅ 2026-03-26
- [x] PostHog / Plausible Analytics 接入（用户识别增强）✅ 2026-03-26
- [x] 错误页面优化（500 / 404）✅ 2026-03-26
- [x] Blog/Docs 示例内容（新增部署文章 + 积分系统深度解析）✅ 2026-03-26

**P3（可选）**
- [x] API Key 管理
- [x] 积分兑换码
- [x] 用户通知中心
- [x] Webhook 日志记录

## 常用命令

```bash
# 启动开发
pnpm dev

# 数据库变更后同步
pnpm db:push

# 生成 Drizzle migration
pnpm db:generate

# 代码格式化
pnpm lint

# 单元测试
pnpm test

# 集成测试（需要数据库，勿指向生产库）
RUN_DB_INTEGRATION_TESTS=1 pnpm test:integration

# 构建（内存较小的机器加 NODE_OPTIONS="--max-old-space-size=3072"）
pnpm build
```

## 开发约定

1. **配置驱动**：产品内容修改优先改 `src/config/site.config.ts`，不要硬编码
2. **国际化**：所有用户可见文字必须通过 `next-intl` 的 `t()` 函数，禁止硬编码
3. **权限检查**：所有 API 路由必须先验证 session，admin API 还需验证 `role === "admin"`。例外：Webhook（签名）、Cron（`CRON_SECRET`）、MCP（API Key）、公开端点（waitlist / referrals track / health）
4. **积分操作**：一律使用 `lib/ai/credits.ts`。费用已知用 `deductCredits`，AI 请求用 `holdCredits` + `settleCredits`，不直接操作数据库
5. **错误处理**：API 返回统一格式 `{ error: string }` 或 `{ data: ... }`（MCP 使用 JSON-RPC 格式）
6. **支付**：新网关实现 `lib/payment/types.ts` 的接口；不要信任 Webhook 里的订阅状态，统一走 `syncSubscription`
7. **组织权限**：统一通过 `lib/organizations/policy.ts` 判断，不在路由里手写角色比较
8. **限流与审计**：公开或高成本接口使用 `checkRateLimit`；敏感操作调用 `recordAuditEvent`
9. **客户端组件**：只能从 `lib/ai/models.ts` 导入模型信息，不能导入 `lib/ai/providers.ts`

## 环境变量

参考 `.env.example`，必填项：
- `DATABASE_URL`
- `BETTER_AUTH_SECRET`
- `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`（生产环境中，每个已启用的 OAuth 提供商都要配置）
- `OPENAI_API_KEY`（AI 功能）
- 至少一个支付网关的密钥：Stripe / Creem / Polar / Dodo Payments（支付功能）
- `RESEND_API_KEY`（邮件功能）
- `CRON_SECRET`（定时任务，未设置时接口拒绝所有请求）

可选：`TURNSTILE_*`（人机验证）、`UPSTASH_REDIS_*`（限流，默认使用 Postgres）
