import { bigint, boolean, doublePrecision, index, integer, jsonb, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export type PayHandle = { kind: "revolut" | "paypal" | "iban" | "blik" | "venmo" | "cashapp" | "other"; value: string };

export const tabs = pgTable(
  "tabs",
  {
    id: text("id").primaryKey(),
    code: text("code").notNull(),
    secret: text("secret").notNull(),
    name: text("name").notNull(),
    baseCurrency: text("base_currency").notNull(),
    kind: text("kind").notNull(), // 'group' | 'shared' | 'demo'
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("tabs_code_idx").on(t.code)],
);

/** A person as Penny knows them across tabs, keyed by an HMAC of their handle. */
export const people = pgTable("people", {
  hash: text("hash").primaryKey(),
  handle: text("handle"), // raw handle, server-side only, used for @mentions; never exposed
  displayName: text("display_name"),
  payHandles: jsonb("pay_handles").$type<PayHandle[]>().notNull().default([]),
  directChatId: text("direct_chat_id"),
  channel: text("channel").notNull(), // 'linq' | 'web'
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const members = pgTable(
  "members",
  {
    id: text("id").primaryKey(),
    tabId: text("tab_id").notNull(),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(),
    personHash: text("person_hash"),
    joinedVia: text("joined_via").notNull(), // 'group' | 'sms' | 'web' | 'mention'
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("members_tab_name_idx").on(t.tabId, t.nameKey), index("members_person_idx").on(t.personHash)],
);

export const chats = pgTable("chats", {
  id: text("id").primaryKey(), // linq chat id or 'web:<session>'
  channel: text("channel").notNull(),
  isGroup: boolean("is_group").notNull(),
  activeTabId: text("active_tab_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const expenses = pgTable(
  "expenses",
  {
    id: text("id").primaryKey(),
    tabId: text("tab_id").notNull(),
    payerMemberId: text("payer_member_id").notNull(),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    currency: text("currency").notNull(),
    fxRate: doublePrecision("fx_rate").notNull(), // 1 unit of `currency` = fxRate units of the tab base currency
    baseMinor: bigint("base_minor", { mode: "number" }).notNull(),
    description: text("description").notNull(),
    owed: jsonb("owed").$type<Record<string, number>>().notNull(), // memberId -> base minor
    source: text("source").notNull(), // 'text' | 'receipt' | 'web'
    sourceRef: text("source_ref"),
    createdByMemberId: text("created_by_member_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
  },
  (t) => [index("expenses_tab_idx").on(t.tabId)],
);

export type ReceiptItem = { name: string; minor: number; claimants: string[] /* member ids */ };

export const receipts = pgTable("receipts", {
  id: text("id").primaryKey(),
  tabId: text("tab_id").notNull(),
  chatId: text("chat_id").notNull(),
  payerMemberId: text("payer_member_id").notNull(),
  merchant: text("merchant"),
  currency: text("currency").notNull(),
  items: jsonb("items").$type<ReceiptItem[]>().notNull(),
  totalMinor: bigint("total_minor", { mode: "number" }).notNull(),
  pollMessageIds: jsonb("poll_message_ids").$type<string[]>().notNull().default([]),
  optionMap: jsonb("option_map").$type<Record<string, number>>().notNull().default({}), // poll option id -> item index
  status: text("status").notNull(), // 'claiming' | 'done' | 'cancelled'
  expenseId: text("expense_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const settlements = pgTable("settlements", {
  id: text("id").primaryKey(),
  tabId: text("tab_id").notNull(),
  fromMemberId: text("from_member_id").notNull(),
  toMemberId: text("to_member_id").notNull(),
  minor: bigint("minor", { mode: "number" }).notNull(),
  source: text("source").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const webhookEvents = pgTable("webhook_events", {
  eventId: text("event_id").primaryKey(),
  eventType: text("event_type").notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
});

export const turns = pgTable("turns", {
  id: serial("id").primaryKey(),
  channel: text("channel").notNull(),
  chatRef: text("chat_ref").notNull(),
  direction: text("direction").notNull(), // 'in' | 'out'
  text: text("text").notNull(), // already redacted
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const llmCalls = pgTable("llm_calls", {
  id: serial("id").primaryKey(),
  purpose: text("purpose").notNull(),
  model: text("model").notNull(),
  latencyMs: integer("latency_ms").notNull(),
  completionTokens: integer("completion_tokens"),
  tokensPerSec: doublePrecision("tokens_per_sec"),
  ok: boolean("ok").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Outbound Linq messages Penny may need to find again (plan lines for PAID stickers, etc.). */
export const messageRefs = pgTable("message_refs", {
  messageId: text("message_id").primaryKey(),
  chatId: text("chat_id").notNull(),
  kind: text("kind").notNull(),
  ref: jsonb("ref").$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
