# SoloSaaS 未完成功能开发计划

> 生成时间：2026-03-26
> 基于项目完整性分析，按优先级排列所有待完成开发任务

---

## 优先级说明

- 🔴 **P0 - 阻塞核心功能**：影响用户完成关键流程，必须优先修复
- 🟠 **P1 - 影响用户体验**：功能不完整，但不阻塞主流程
- 🟡 **P2 - 产品完整性**：完善产品质量的锦上添花
- 🟢 **P3 - 可选增强**：对特定场景有用，可延后处理

---

## 🔴 P0：阻塞核心功能（必须先做）

### Task 1：修复 Creem 前端结账写死为 Stripe 的问题

**问题**：`components/billing/billing-actions.tsx` 第 64 行 `provider` 写死为 `"stripe"`，导致 Creem 支付通道对用户完全不可用。

**影响文件**：
- `src/components/billing/billing-actions.tsx`
- `src/app/[locale]/(dashboard)/settings/billing/page.tsx`

**开发步骤**：
1. 在 `BillingActionsProps` 中增加 `provider?: "stripe" | "creem"` prop
2. `handleCheckout` 中将 `body.provider` 改为使用传入的 prop（默认 `"stripe"`）
3. Billing 页面判断地区或配置决定显示哪个支付按钮
4. 测试 Creem Checkout 完整流程

**预估工时**：2h

---

### Task 2：定价页年付/月付切换实现

**问题**：`components/landing/pricing.tsx` 有切换 UI 骨架，但没有 state 切换，年付价格从不显示。

**影响文件**：
- `src/components/landing/pricing.tsx`

**开发步骤**：
1. 添加 `"use client"` 指令
2. 增加 `const [billing, setBilling] = useState<"monthly" | "yearly">("monthly")` state
3. 切换按钮绑定 state
4. 价格展示、Checkout 按钮的 `interval` prop 均依赖 `billing` state
5. 年付标注节省百分比（`yearlyPrice / (monthlyPrice * 12)` 计算）

**预估工时**：2h

---

### Task 3：Billing 页面 i18n 补全

**问题**：`settings/billing/page.tsx` 中所有卡片标题、描述均为硬编码英文，中文用户看到英文界面。

**影响文件**：
- `src/app/[locale]/(dashboard)/settings/billing/page.tsx`
- `src/i18n/locales/en.json`
- `src/i18n/locales/zh.json`

**开发步骤**：
1. 在 `billing` i18n key 下补充所有缺失 key（`title`、`subtitle`、`currentPlan`、`upgradeTitle` 等均已存在但未使用）
2. 将页面改为 async server component 中调用 `getTranslations("billing")`
3. 所有硬编码字符串替换为 `t("xxx")`
4. 中文翻译同步更新到 `zh.json`

**预估工时**：1.5h

---

## 🟠 P1：影响用户体验（第二阶段）

### Task 4：AI 聊天历史持久化

**问题**：聊天记录仅存在内存中，刷新即丢失，用户无法查看历史对话。

**影响文件（需新增/修改）**：
- `src/db/schema/conversations.ts` — 新建 conversations 表和 messages 表
- `src/db/schema/index.ts` — 导出新 schema
- `src/app/api/ai/chat/route.ts` — 保存消息到数据库
- `src/app/api/conversations/route.ts` — 新增：获取/创建会话 API
- `src/app/api/conversations/[id]/route.ts` — 新增：获取单个会话消息
- `src/components/ai/chat-interface.tsx` — 读取/写入历史
- `src/components/ai/chat-history.tsx` — 新增：左侧会话列表组件
- `src/app/[locale]/(dashboard)/ai/chat/page.tsx` — 布局改为双列

**数据库 Schema 设计**：

```typescript
// conversations 表
export const conversation = pgTable("conversation", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  title: text("title").notNull().default("New Chat"),
  model: text("model").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// messages 表
export const message = pgTable("message", {
  id: text("id").primaryKey(),
  conversationId: text("conversation_id").notNull(),
  role: text("role").notNull(), // "user" | "assistant"
  content: text("content").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
```

**开发步骤**：
1. 创建 Schema，运行 `pnpm db:push`
2. 实现会话 CRUD API
3. 聊天 API 保存每条消息
4. 前端加载历史会话列表，支持切换/新建
5. i18n 补充相关 key

**预估工时**：8h

---

### Task 5：Settings 页面增强

**问题**：设置页功能过于单薄，缺少密码修改、头像上传、账户删除功能。

#### Task 5a：修改密码（邮箱密码用户）
**影响文件**：
- `src/components/settings/settings-form.tsx`
- `src/app/api/settings/password/route.ts` — 新增

**开发步骤**：
1. 在 Settings 页面添加"修改密码"卡片（仅对邮箱密码用户显示）
2. 新建 API：验证旧密码 → 调用 `auth.api.changePassword` → 返回结果
3. 前端表单：旧密码 / 新密码 / 确认新密码 三个字段

**预估工时**：3h

#### Task 5b：头像上传
**影响文件**：
- `src/components/settings/settings-form.tsx`
- `src/app/api/upload/route.ts` — 已有，扩展支持头像类型
- `src/app/api/settings/avatar/route.ts` — 新增

**开发步骤**：
1. Settings 表单加头像预览 + 点击上传
2. 调用现有 `/api/upload` 上传到 R2
3. 新建 API 更新 `user.image` 字段
4. 限制图片大小（5MB）和类型（jpg/png/webp）

**预估工时**：4h

#### Task 5c：删除账户
**影响文件**：
- `src/components/settings/settings-form.tsx`
- `src/app/api/settings/delete-account/route.ts` — 新增

**开发步骤**：
1. 添加"危险区域"卡片，含"删除账户"按钮
2. 点击弹出确认 Dialog，要求输入邮箱确认
3. API 删除用户所有数据（user、sessions、credits、subscriptions 等）
4. 删除成功后重定向到首页并清除 session

**预估工时**：4h

---

### Task 6：管理后台增强

#### Task 6a：用户积分明细页
**影响文件**：
- `src/app/[locale]/(admin)/admin/users/[id]/page.tsx` — 新增
- `src/app/[locale]/(admin)/admin/users/[id]/credits/page.tsx` — 新增

**开发步骤**：
1. 用户列表行添加"查看详情"链接
2. 详情页展示：基本信息 / 积分账户 / 积分批次（含过期时间）/ 交易记录

**预估工时**：4h

#### Task 6b：收入/订阅概览
**影响文件**：
- `src/app/[locale]/(admin)/admin/revenue/page.tsx` — 新增

**开发步骤**：
1. 查询 subscriptions 表，展示 MRR、ARR、活跃订阅数
2. 按计划类型分组汇总
3. 最近订阅列表（含用户、计划、金额、状态）

**预估工时**：4h

#### Task 6c：AI 使用统计图表
**影响文件**：
- `src/app/[locale]/(admin)/admin/page.tsx`

**开发步骤**：
1. 安装 `recharts` 或 `@nivo/bar`
2. 查询每日 AI 请求数（按 model 分组）
3. 在管理首页 Overview 上方添加折线图 / 柱状图

**预估工时**：3h

---

### Task 7：管理后台 i18n 补全

**问题**：用户列表的搜索框、分页按钮、toast 错误信息使用硬编码英文。

**影响文件**：
- `src/app/[locale]/(admin)/admin/users/page.tsx`
- `src/components/billing/billing-actions.tsx`（toast 错误文字用 `t("loading")` 替代了实际错误）
- `src/i18n/locales/en.json` / `zh.json`

**开发步骤**：
1. 给 admin i18n 命名空间添加缺失 key：`search`、`searchPlaceholder`、`previous`、`next`、`page`、`of`
2. 修复 `billing-actions.tsx` 中 toast.error 使用的翻译 key

**预估工时**：1h

---

## 🟡 P2：产品完整性（第三阶段）

### Task 8：邮件通知补全

**问题**：目前只有验证邮件和重置密码邮件，缺少关键业务通知。

**影响文件**：
- `src/mail/templates/welcome.tsx` — 新增
- `src/mail/templates/purchase-success.tsx` — 新增
- `src/mail/templates/subscription-cancelled.tsx` — 新增
- `src/mail/index.ts` — 新增对应发送函数

**开发步骤**：

1. **欢迎邮件**：用户registration后（目前 `onCreateUser` 只发放积分，未发邮件）
   - 触发点：`lib/auth/index.ts` `onCreateUser` 函数
   
2. **购买成功通知**：Stripe / Creem Webhook 处理成功后
   - 触发点：`api/webhooks/stripe/route.ts` 和 `api/webhooks/creem/route.ts`
   
3. **订阅取消通知**：订阅状态变为 cancelled 时
   - 触发点：上述 Webhook

**每个模板内容**：品牌 Logo + 正文 + CTA 按钮 + 页脚

**预估工时**：5h

---

### Task 9：Analytics 接入

**问题**：`site.config.ts` 中有 PostHog / Plausible 配置，但项目中没有实际接入代码。

**影响文件**：
- `src/components/providers/analytics-provider.tsx` — 新增
- `src/app/[locale]/layout.tsx`

#### Task 9a：PostHog 接入
**开发步骤**：
1. 安装 `posthog-js` 和 `posthog-node`
2. 创建 `PostHogProvider` 客户端组件
3. 在根 layout 中注入，env key 非空时才启用
4. 服务端使用 `posthog-node` 记录关键事件（注册、购买等）

**预估工时**：3h

#### Task 9b：Plausible 接入
**开发步骤**：
1. 创建 `PlausibleProvider` 组件，注入 `<script>` 标签
2. 在根 layout 中按 env 条件注入

**预估工时**：1h

---

### Task 10：错误页面优化

**问题**：虽然有 `error.tsx` 和 `not-found.tsx`，但样式简陋。

**开发步骤**：
1. 优化 `error.tsx`：显示错误代码、友好提示、"回到首页"按钮
2. 优化 `not-found.tsx`：404 图示 + 搜索建议

**预估工时**：2h

---

### Task 11：补充 Blog / Docs 示例内容

**问题**：`content/blog/` 和 `content/docs/` 目录下没有实际内容，作为模板对使用者无参考价值。

**开发步骤**：
1. 在 `content/blog/` 创建 2-3 篇示例博文（重点介绍产品特性）
2. 在 `content/docs/` 创建快速入门文档结构（Getting Started、Configuration、Deployment）
3. 确保 frontmatter 格式完整，velite 能正确解析

**预估工时**：4h（写内容为主）

---

## 🟢 P3：可选增强（按需处理）

### Task 12：API Key 管理（高级功能）
用户可以在 Dashboard 生成 API Key，供第三方应用调用 AI 接口。

**影响**：需要新增 `apiKey` 表、API Key 鉴权中间件、管理页面

**预估工时**：8h

---

### Task 13：积分充值礼券码（Coupon）
管理员可以生成兑换码，用户输入后获得积分。

**影响**：需要 `coupon` 表、兑换 API、前端输入框

**预估工时**：6h

---

### Task 14：用户通知中心
在 Dashboard 展示系统通知（订阅续费提醒、积分即将过期等）。

**影响**：需要 `notification` 表、定时任务、前端通知 Badge

**预估工时**：8h

---

### Task 15：Webhook 日志记录
记录每次 Stripe/Creem Webhook 的原始请求和处理结果，方便排查支付问题。

**影响文件**：
- `src/db/schema/webhooks.ts` — 新增
- `src/app/api/webhooks/stripe/route.ts`
- `src/app/api/webhooks/creem/route.ts`
- `src/app/[locale]/(admin)/admin/webhooks/page.tsx` — 新增

**预估工时**：4h

---

## 📅 推荐执行顺序

```
第 1 周（修复关键 Bug）
├── Task 1：Creem 结账修复（2h）
├── Task 2：定价页年付切换（2h）
└── Task 3：Billing 页 i18n（1.5h）

第 2 周（用户体验提升）
├── Task 4：聊天历史持久化（8h）
├── Task 5a：密码修改（3h）
└── Task 7：Admin i18n 修复（1h）

第 3 周（产品完整性）
├── Task 5b：头像上传（4h）
├── Task 5c：删除账户（4h）
├── Task 6a：用户积分明细（4h）
└── Task 8：邮件通知（5h）

第 4 周（数据与运营）
├── Task 6b：收入概览（4h）
├── Task 6c：AI 使用图表（3h）
├── Task 9：Analytics 接入（4h）
└── Task 11：示例内容（4h）

后续（按需）
├── Task 12：API Key 管理
├── Task 13：兑换码
├── Task 14：通知中心
└── Task 15：Webhook 日志
```

---

## 📊 工时汇总

| 优先级 | 任务数 | 估计工时 |
|--------|--------|----------|
| P0 - 必须 | 3 | ~5.5h |
| P1 - 重要 | 4 | ~27h |
| P2 - 完善 | 4 | ~15h |
| P3 - 可选 | 4 | ~26h |
| **合计** | **15** | **~73.5h** |
