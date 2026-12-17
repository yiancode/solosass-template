import { index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth";

export const aiChat = pgTable(
  "ai_chat",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    title: text("title").notNull().default("New Chat"),
    model: text("model").notNull(),
    provider: text("provider").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => ({
    userIdIdx: index("ai_chat_user_id_idx").on(table.userId),
    createdAtIdx: index("ai_chat_created_at_idx").on(table.userId, table.createdAt),
  })
);

export const aiMessage = pgTable(
  "ai_message",
  {
    id: text("id").primaryKey(),
    chatId: text("chat_id")
      .notNull()
      .references(() => aiChat.id, { onDelete: "cascade" }),
    role: text("role").$type<"user" | "assistant" | "system">().notNull(),
    content: text("content").notNull(),
    promptTokens: integer("prompt_tokens").default(0),
    completionTokens: integer("completion_tokens").default(0),
    creditsUsed: integer("credits_used").default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => ({
    chatIdIdx: index("ai_message_chat_id_idx").on(table.chatId),
  })
);

export const aiUsageLog = pgTable(
  "ai_usage_log",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    // Usage outlives the chat: without this, chats with any usage cannot be deleted
    chatId: text("chat_id").references(() => aiChat.id, { onDelete: "set null" }),
    model: text("model").notNull(),
    feature: text("feature").$type<"chat" | "image" | "mcp">().notNull().default("chat"),
    creditsCharged: integer("credits_charged").notNull(),
    latencyMs: integer("latency_ms"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => ({
    userIdIdx: index("ai_usage_log_user_id_idx").on(table.userId, table.createdAt),
  })
);
