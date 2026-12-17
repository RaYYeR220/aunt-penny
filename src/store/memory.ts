import type { Currency } from "@/lib/money";
import { displayName, nameKey, newId, newSecret, newTabCode } from "./ids";
import type { Chat, ExpenseRow, LlmCall, Member, PayHandle, Person, Receipt, SettlementRow, Store, Tab, Turn } from "./types";

/** In-memory Store used by tests and local experiments. Mirrors PgStore semantics. */
export class MemoryStore implements Store {
  events = new Set<string>();
  chats = new Map<string, Chat>();
  tabs = new Map<string, Tab>();
  people = new Map<string, Person>();
  members = new Map<string, Member>();
  expenses = new Map<string, ExpenseRow & { voided?: boolean }>();
  settlements: SettlementRow[] = [];
  receipts = new Map<string, Receipt>();
  turns: Turn[] = [];
  llm: LlmCall[] = [];
  refs = new Map<string, { chatId: string; kind: string; ref: Record<string, unknown> }>();

  async claimEvent(eventId: string) {
    if (this.events.has(eventId)) return false;
    this.events.add(eventId);
    return true;
  }
  async getChat(id: string) {
    return this.chats.get(id) ?? null;
  }
  async upsertChat(chat: Chat) {
    const existing = this.chats.get(chat.id);
    const next = existing ? { ...existing, isGroup: chat.isGroup } : chat;
    this.chats.set(chat.id, next);
    return next;
  }
  async setChatTab(chatId: string, tabId: string | null) {
    const c = this.chats.get(chatId);
    if (c) c.activeTabId = tabId;
  }
  async createTab(input: { name: string; baseCurrency: Currency; kind: Tab["kind"] }) {
    let code = newTabCode();
    while ([...this.tabs.values()].some((t) => t.code === code)) code = newTabCode();
    const tab: Tab = { id: newId(), code, secret: newSecret(), createdAt: new Date(), ...input };
    this.tabs.set(tab.id, tab);
    return tab;
  }
  async getTab(id: string) {
    return this.tabs.get(id) ?? null;
  }
  async getTabByCode(code: string) {
    return [...this.tabs.values()].find((t) => t.code === code.toUpperCase()) ?? null;
  }
  async setTabCurrency(tabId: string, currency: Currency) {
    const t = this.tabs.get(tabId);
    if (t) t.baseCurrency = currency;
  }
  async renameTab(tabId: string, name: string) {
    const t = this.tabs.get(tabId);
    if (t) t.name = name;
  }
  async getPerson(hash: string) {
    return this.people.get(hash) ?? null;
  }
  async upsertPerson(p: { hash: string; channel: string; handle?: string | null; directChatId?: string | null }) {
    const existing = this.people.get(p.hash);
    const next: Person = existing
      ? { ...existing, handle: p.handle ?? existing.handle, directChatId: p.directChatId ?? existing.directChatId }
      : { hash: p.hash, channel: p.channel, handle: p.handle ?? null, directChatId: p.directChatId ?? null, displayName: null, payHandles: [] };
    this.people.set(p.hash, next);
    return next;
  }
  async setPersonName(hash: string, name: string) {
    const p = this.people.get(hash);
    if (p) p.displayName = name;
  }
  async setPayHandles(hash: string, handles: PayHandle[]) {
    const p = this.people.get(hash);
    if (p) p.payHandles = handles;
  }
  async listMemberChats(tabId: string) {
    const out: { memberId: string; personHash: string; chatId: string }[] = [];
    for (const m of this.members.values()) {
      if (m.tabId !== tabId || !m.personHash) continue;
      const p = this.people.get(m.personHash);
      if (p?.directChatId) out.push({ memberId: m.id, personHash: p.hash, chatId: p.directChatId });
    }
    return out;
  }
  async listGroupChats(tabId: string) {
    return [...this.chats.values()].filter((c) => c.isGroup && c.activeTabId === tabId && c.channel === "linq").map((c) => c.id);
  }
  async listMembers(tabId: string) {
    return [...this.members.values()].filter((m) => m.tabId === tabId).sort((a, b) => +a.createdAt - +b.createdAt);
  }
  async findMemberByPerson(tabId: string, personHash: string) {
    return [...this.members.values()].find((m) => m.tabId === tabId && m.personHash === personHash) ?? null;
  }
  async ensureMember(tabId: string, name: string, joinedVia: string, personHash?: string | null) {
    const pretty = displayName(name);
    let key = nameKey(pretty);
    let existing = [...this.members.values()].find((m) => m.tabId === tabId && nameKey(m.name) === key);
    if (existing && personHash && existing.personHash && existing.personHash !== personHash) {
      // Same name, different person: keep both apart.
      let n = 2;
      while ([...this.members.values()].some((m) => m.tabId === tabId && nameKey(m.name) === `${key} ${n}`)) n++;
      key = `${key} ${n}`;
      existing = undefined;
      return this.insertMember(tabId, `${pretty} ${n}`, joinedVia, personHash);
    }
    if (existing) {
      if (personHash && !existing.personHash) existing.personHash = personHash;
      return existing;
    }
    return this.insertMember(tabId, pretty, joinedVia, personHash ?? null);
  }
  private insertMember(tabId: string, name: string, joinedVia: string, personHash: string | null) {
    const m: Member = { id: newId(), tabId, name, personHash, joinedVia, createdAt: new Date(Date.now() + this.members.size) };
    this.members.set(m.id, m);
    return m;
  }
  async bindMember(memberId: string, personHash: string) {
    const m = this.members.get(memberId);
    if (m) m.personHash = personHash;
  }
  async renameMember(memberId: string, name: string) {
    const m = this.members.get(memberId);
    if (m) m.name = displayName(name);
  }
  async mergeMembers(tabId: string, keepId: string, dropId: string) {
    for (const e of this.expenses.values()) {
      if (e.tabId !== tabId) continue;
      if (e.payerMemberId === dropId) e.payerMemberId = keepId;
      if (e.createdByMemberId === dropId) e.createdByMemberId = keepId;
      if (dropId in e.owed) {
        e.owed[keepId] = (e.owed[keepId] ?? 0) + e.owed[dropId];
        delete e.owed[dropId];
      }
    }
    for (const s of this.settlements) {
      if (s.tabId !== tabId) continue;
      if (s.fromMemberId === dropId) s.fromMemberId = keepId;
      if (s.toMemberId === dropId) s.toMemberId = keepId;
    }
    this.members.delete(dropId);
  }
  async addExpense(e: Omit<ExpenseRow, "id" | "createdAt">) {
    const row: ExpenseRow = { ...e, id: newId(), createdAt: new Date(Date.now() + this.expenses.size) };
    this.expenses.set(row.id, row);
    return row;
  }
  async voidExpense(id: string) {
    const e = this.expenses.get(id);
    if (e) e.voided = true;
  }
  async listExpenses(tabId: string) {
    return [...this.expenses.values()].filter((e) => e.tabId === tabId && !e.voided).sort((a, b) => +a.createdAt - +b.createdAt);
  }
  async addSettlement(s: Omit<SettlementRow, "id" | "createdAt">) {
    const row: SettlementRow = { ...s, id: newId(), createdAt: new Date() };
    this.settlements.push(row);
    return row;
  }
  async listSettlements(tabId: string) {
    return this.settlements.filter((s) => s.tabId === tabId);
  }
  async createReceipt(r: Omit<Receipt, "id">) {
    const row: Receipt = { ...r, id: newId() };
    this.receipts.set(row.id, row);
    return row;
  }
  async updateReceipt(id: string, patch: Partial<Omit<Receipt, "id">>) {
    const r = this.receipts.get(id);
    if (r) Object.assign(r, patch);
  }
  async getReceipt(id: string) {
    return this.receipts.get(id) ?? null;
  }
  async getReceiptByPollMessage(messageId: string) {
    return [...this.receipts.values()].find((r) => r.pollMessageIds.includes(messageId)) ?? null;
  }
  async getOpenReceipt(tabId: string) {
    return [...this.receipts.values()].reverse().find((r) => r.tabId === tabId && r.status === "claiming") ?? null;
  }
  async logTurn(t: Omit<Turn, "createdAt">) {
    this.turns.push({ ...t, createdAt: new Date() });
  }
  async recentTurns(limit: number) {
    return this.turns.slice(-limit).reverse();
  }
  async logLlmCall(c: LlmCall) {
    this.llm.push({ ...c, createdAt: new Date() });
  }
  async lastLlmCall() {
    return this.llm.at(-1) ?? null;
  }
  async saveMessageRef(messageId: string, chatId: string, kind: string, ref: Record<string, unknown>) {
    this.refs.set(messageId, { chatId, kind, ref });
  }
  async getMessageRef(messageId: string) {
    return this.refs.get(messageId) ?? null;
  }
  async latestMessageRef(chatId: string, kind: string, match: Record<string, unknown>) {
    let found: string | null = null;
    for (const [id, r] of this.refs) {
      if (r.chatId === chatId && r.kind === kind && Object.entries(match).every(([k, v]) => r.ref[k] === v)) found = id;
    }
    return found;
  }
  async stats() {
    return { tabs: this.tabs.size, people: this.people.size, expenses: this.expenses.size, settlements: this.settlements.length };
  }
}
