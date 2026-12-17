import type { Currency } from "@/lib/money";
import type { PayHandle, ReceiptItem } from "@/db/schema";

export type { PayHandle, ReceiptItem };

export type Tab = { id: string; code: string; secret: string; name: string; baseCurrency: Currency; kind: "group" | "shared" | "demo"; createdAt: Date };
export type Person = { hash: string; handle: string | null; displayName: string | null; payHandles: PayHandle[]; directChatId: string | null; channel: string };
export type Member = { id: string; tabId: string; name: string; personHash: string | null; joinedVia: string; createdAt: Date };
export type Chat = { id: string; channel: string; isGroup: boolean; activeTabId: string | null };
export type ExpenseRow = {
  id: string;
  tabId: string;
  payerMemberId: string;
  amountMinor: number;
  currency: Currency;
  fxRate: number;
  baseMinor: number;
  description: string;
  owed: Record<string, number>;
  source: string;
  sourceRef: string | null;
  createdByMemberId: string | null;
  createdAt: Date;
};
export type SettlementRow = { id: string; tabId: string; fromMemberId: string; toMemberId: string; minor: number; source: string; createdAt: Date };
export type Receipt = {
  id: string;
  tabId: string;
  chatId: string;
  payerMemberId: string;
  merchant: string | null;
  currency: Currency;
  items: ReceiptItem[];
  totalMinor: number;
  pollMessageIds: string[];
  optionMap: Record<string, number>;
  status: "claiming" | "done" | "cancelled";
  expenseId: string | null;
};
export type LlmCall = { purpose: string; model: string; latencyMs: number; completionTokens: number | null; tokensPerSec: number | null; ok: boolean; createdAt?: Date };
export type Turn = { channel: string; chatRef: string; direction: "in" | "out"; text: string; createdAt: Date };

export interface Store {
  claimEvent(eventId: string, eventType: string): Promise<boolean>;

  getChat(id: string): Promise<Chat | null>;
  upsertChat(chat: Chat): Promise<Chat>;
  setChatTab(chatId: string, tabId: string | null): Promise<void>;

  createTab(input: { name: string; baseCurrency: Currency; kind: Tab["kind"] }): Promise<Tab>;
  getTab(id: string): Promise<Tab | null>;
  getTabByCode(code: string): Promise<Tab | null>;
  setTabCurrency(tabId: string, currency: Currency): Promise<void>;
  renameTab(tabId: string, name: string): Promise<void>;

  getPerson(hash: string): Promise<Person | null>;
  upsertPerson(p: { hash: string; channel: string; handle?: string | null; directChatId?: string | null }): Promise<Person>;
  setPersonName(hash: string, name: string): Promise<void>;
  setPayHandles(hash: string, handles: PayHandle[]): Promise<void>;
  /** Members of the tab joined to people who have a direct chat with Penny (for shared-tab updates). */
  listMemberChats(tabId: string): Promise<{ memberId: string; personHash: string; chatId: string }[]>;

  listMembers(tabId: string): Promise<Member[]>;
  /** iMessage group chats that keep this tab. */
  listGroupChats(tabId: string): Promise<string[]>;
  findMemberByPerson(tabId: string, personHash: string): Promise<Member | null>;
  /** Finds a member by name (case-insensitive) or creates it. Never steals a name bound to someone else. */
  ensureMember(tabId: string, name: string, joinedVia: string, personHash?: string | null): Promise<Member>;
  bindMember(memberId: string, personHash: string): Promise<void>;
  renameMember(memberId: string, name: string): Promise<void>;
  mergeMembers(tabId: string, keepId: string, dropId: string): Promise<void>;

  addExpense(e: Omit<ExpenseRow, "id" | "createdAt">): Promise<ExpenseRow>;
  voidExpense(id: string): Promise<void>;
  listExpenses(tabId: string): Promise<ExpenseRow[]>;

  addSettlement(s: Omit<SettlementRow, "id" | "createdAt">): Promise<SettlementRow>;
  listSettlements(tabId: string): Promise<SettlementRow[]>;

  createReceipt(r: Omit<Receipt, "id">): Promise<Receipt>;
  updateReceipt(id: string, patch: Partial<Omit<Receipt, "id">>): Promise<void>;
  getReceipt(id: string): Promise<Receipt | null>;
  getReceiptByPollMessage(messageId: string): Promise<Receipt | null>;
  getOpenReceipt(tabId: string): Promise<Receipt | null>;

  logTurn(t: Omit<Turn, "createdAt">): Promise<void>;
  recentTurns(limit: number): Promise<Turn[]>;

  logLlmCall(c: LlmCall): Promise<void>;
  lastLlmCall(): Promise<LlmCall | null>;

  saveMessageRef(messageId: string, chatId: string, kind: string, ref: Record<string, unknown>): Promise<void>;
  getMessageRef(messageId: string): Promise<{ chatId: string; kind: string; ref: Record<string, unknown> } | null>;
  /** Most recent message of `kind` in `chatId` whose ref contains every key/value in `match`. */
  latestMessageRef(chatId: string, kind: string, match: Record<string, unknown>): Promise<string | null>;

  stats(): Promise<{ tabs: number; people: number; expenses: number; settlements: number }>;
}
