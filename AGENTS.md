# SoloSaaS - 项目上下文

> 每次开新对话窗口请先读此文件，再开始开发。

## 项目简介

**SoloSaaS** 是一个面向独立开发者的开箱即用 AI SaaS Next.js 模板，核心功能：
- 认证（Better Auth）：GitHub/Google/LinuxDo/微信扫码 + Email/Password
- 支付：Stripe + Creem（订阅 + 积分包）
- 积分系统：FIFO 批次消耗 + 过期管理
- AI 多模型：Vercel AI SDK（OpenAI/Anthropic/Google/DeepSeek/Groq）
- 国际化：next-intl（中/英）
- 管理后台：用户管理、积分发放、使用统计

## 技术栈

| 层次 | 选型 |
|------|------|
| 框架 | Next.js 15 App Router + React 19 + TypeScript |
| 样式 | Tailwind CSS 4 + shadcn/ui |
| 认证 | Better Auth |
| 数据库 | Drizzle ORM + PostgreSQL (Neon) |
| 支付 | Stripe + Creem |
| AI | Vercel AI SDK |
| 邮件 | Resend |
| 存储 | Cloudflare R2 |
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
├── config/site.config.ts       # 全局配置（改这里定制产品）
├── db/schema/                  # Drizzle ORM Schema
├── lib/ai/credits.ts           # 积分核心逻辑
├── lib/auth/index.ts           # Better Auth 配置
└── i18n/locales/               # 翻译文件（en.json / zh.json）
```

## 当前开发状态

**总体完成度：约 98%**，P0 + P1 + P2 全部完成，产品功能完整。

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
- [ ] API Key 管理
- [ ] 积分兑换码
- [ ] 用户通知中心
- [ ] Webhook 日志记录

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

# 构建
pnpm build
```

## 开发约定

1. **配置驱动**：产品内容修改优先改 `src/config/site.config.ts`，不要硬编码
2. **国际化**：所有用户可见文字必须通过 `next-intl` 的 `t()` 函数，禁止硬编码
3. **权限检查**：所有 API 路由必须先验证 session，admin API 还需验证 `role === "admin"`
4. **积分操作**：一律使用 `lib/ai/credits.ts` 中的 `addCredits`/`deductCredits` 函数，不直接操作数据库
5. **错误处理**：API 返回统一格式 `{ error: string }` 或 `{ data: ... }`

## 环境变量

参考 `.env.example`，必填项：
- `DATABASE_URL`
- `BETTER_AUTH_SECRET`
- `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`（至少一个 OAuth）
- `OPENAI_API_KEY`（AI 功能）
- `STRIPE_SECRET_KEY` + `STRIPE_WEBHOOK_SECRET`（支付功能）
- `RESEND_API_KEY`（邮件功能）
