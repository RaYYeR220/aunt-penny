import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as s from "@/db/schema";
import type { Currency } from "@/lib/money";
import { displayName, nameKey, newId, newSecret, newTabCode } from "./ids";
import type { Chat, ExpenseRow, LlmCall, Member, PayHandle, Person, Receipt, SettlementRow, Store, Tab } from "./types";

type Db = ReturnType<typeof drizzle<typeof s>>;

const toTab = (r: typeof s.tabs.$inferSelect): Tab => ({ ...r, baseCurrency: r.baseCurrency as Currency, kind: r.kind as Tab["kind"] });
const toMember = (r: typeof s.members.$inferSelect): Member => ({
  id: r.id,
  tabId: r.tabId,
  name: r.name,
  personHash: r.personHash,
  joinedVia: r.joinedVia,
  createdAt: r.createdAt,
});
const toExpense = (r: typeof s.expenses.$inferSelect): ExpenseRow => ({
  id: r.id,
  tabId: r.tabId,
  payerMemberId: r.payerMemberId,
  amountMinor: Number(r.amountMinor),
  currency: r.currency as Currency,
  fxRate: r.fxRate,
  baseMinor: Number(r.baseMinor),
  description: r.description,
  owed: r.owed,
  source: r.source,
  sourceRef: r.sourceRef,
  createdByMemberId: r.createdByMemberId,
  createdAt: r.createdAt,
});
const toReceipt = (r: typeof s.receipts.$inferSelect): Receipt => ({
  ...r,
  currency: r.currency as Currency,
  totalMinor: Number(r.totalMinor),
  status: r.status as Receipt["status"],
});

export class PgStore implements Store {
  constructor(private db: Db) {}

  static fromEnv(): PgStore {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    return new PgStore(drizzle(neon(url), { schema: s }));
  }

  async claimEvent(eventId: string, eventType: string) {
    const rows = await this.db.insert(s.webhookEvents).values({ eventId, eventType }).onConflictDoNothing().returning({ id: s.webhookEvents.eventId });
    return rows.length === 1;
  }

  async getChat(id: string) {
    const [r] = await this.db.select().from(s.chats).where(eq(s.chats.id, id));
    return r ? { id: r.id, channel: r.channel, isGroup: r.isGroup, activeTabId: r.activeTabId } : null;
  }
  async upsertChat(chat: Chat) {
    const [r] = await this.db
      .insert(s.chats)
      .values(chat)
      .onConflictDoUpdate({ target: s.chats.id, set: { isGroup: chat.isGroup } })
      .returning();
    return { id: r.id, channel: r.channel, isGroup: r.isGroup, activeTabId: r.activeTabId };
  }
  async setChatTab(chatId: string, tabId: string | null) {
    await this.db.update(s.chats).set({ activeTabId: tabId }).where(eq(s.chats.id, chatId));
  }

  async createTab(input: { name: string; baseCurrency: Currency; kind: Tab["kind"] }) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const rows = await this.db
        .insert(s.tabs)
        .values({ id: newId(), code: newTabCode(), secret: newSecret(), ...input })
        .onConflictDoNothing()
        .returning();
      if (rows[0]) return toTab(rows[0]);
    }
    throw new Error("could not allocate a tab code");
  }
  async getTab(id: string) {
    const [r] = await this.db.select().from(s.tabs).where(eq(s.tabs.id, id));
    return r ? toTab(r) : null;
  }
  async getTabByCode(code: string) {
    const [r] = await this.db.select().from(s.tabs).where(eq(s.tabs.code, code.toUpperCase()));
    return r ? toTab(r) : null;
  }
  async setTabCurrency(tabId: string, currency: Currency) {
    await this.db.update(s.tabs).set({ baseCurrency: currency }).where(eq(s.tabs.id, tabId));
  }
  async renameTab(tabId: string, name: string) {
    await this.db.update(s.tabs).set({ name }).where(eq(s.tabs.id, tabId));
  }

  async getPerson(hash: string) {
    const [r] = await this.db.select().from(s.people).where(eq(s.people.hash, hash));
    return r ? ({ hash: r.hash, handle: r.handle, displayName: r.displayName, payHandles: r.payHandles, directChatId: r.directChatId, channel: r.channel } satisfies Person) : null;
  }
  async upsertPerson(p: { hash: string; channel: string; handle?: string | null; directChatId?: string | null }) {
    const set: Partial<typeof s.people.$inferInsert> = {};
    if (p.handle) set.handle = p.handle;
    if (p.directChatId) set.directChatId = p.directChatId;
    const insert = this.db.insert(s.people).values({ hash: p.hash, channel: p.channel, handle: p.handle ?? null, directChatId: p.directChatId ?? null });
    if (Object.keys(set).length) await insert.onConflictDoUpdate({ target: s.people.hash, set });
    else await insert.onConflictDoNothing();
    return (await this.getPerson(p.hash))!;
  }
  async setPersonName(hash: string, name: string) {
    await this.db.update(s.people).set({ displayName: name }).where(eq(s.people.hash, hash));
  }
  async setPayHandles(hash: string, handles: PayHandle[]) {
    await this.db.update(s.people).set({ payHandles: handles }).where(eq(s.people.hash, hash));
  }
  async listMemberChats(tabId: string) {
    const rows = await this.db
      .select({ memberId: s.members.id, personHash: s.people.hash, chatId: s.people.directChatId })
      .from(s.members)
      .innerJoin(s.people, eq(s.members.personHash, s.people.hash))
      .where(eq(s.members.tabId, tabId));
    return rows.filter((r): r is { memberId: string; personHash: string; chatId: string } => !!r.chatId);
  }

  async listGroupChats(tabId: string) {
    const rows = await this.db
      .select({ id: s.chats.id })
      .from(s.chats)
      .where(and(eq(s.chats.activeTabId, tabId), eq(s.chats.isGroup, true), eq(s.chats.channel, "linq")));
    return rows.map((r) => r.id);
  }
  async listMembers(tabId: string) {
    const rows = await this.db.select().from(s.members).where(eq(s.members.tabId, tabId)).orderBy(s.members.createdAt);
    return rows.map(toMember);
  }
  async findMemberByPerson(tabId: string, personHash: string) {
    const [r] = await this.db.select().from(s.members).where(and(eq(s.members.tabId, tabId), eq(s.members.personHash, personHash)));
    return r ? toMember(r) : null;
  }
  async ensureMember(tabId: string, name: string, joinedVia: string, personHash?: string | null): Promise<Member> {
    const pretty = displayName(name);
    const key = nameKey(pretty);
    const [existing] = await this.db.select().from(s.members).where(and(eq(s.members.tabId, tabId), eq(s.members.nameKey, key)));
    if (existing) {
      if (personHash && existing.personHash && existing.personHash !== personHash) {
        for (let n = 2; n < 20; n++) {
          const rows = await this.db
            .insert(s.members)
            .values({ id: newId(), tabId, name: `${pretty} ${n}`, nameKey: `${key} ${n}`, personHash, joinedVia })
            .onConflictDoNothing()
            .returning();
          if (rows[0]) return toMember(rows[0]);
        }
        throw new Error("too many members with the same name");
      }
      if (personHash && !existing.personHash) {
        await this.db.update(s.members).set({ personHash }).where(eq(s.members.id, existing.id));
        existing.personHash = personHash;
      }
      return toMember(existing);
    }
    const rows = await this.db
      .insert(s.members)
      .values({ id: newId(), tabId, name: pretty, nameKey: key, personHash: personHash ?? null, joinedVia })
      .onConflictDoNothing()
      .returning();
    if (rows[0]) return toMember(rows[0]);
    return this.ensureMember(tabId, name, joinedVia, personHash); // lost a race: read the winner
  }
  async bindMember(memberId: string, personHash: string) {
    await this.db.update(s.members).set({ personHash }).where(eq(s.members.id, memberId));
  }
  async renameMember(memberId: string, name: string) {
    const pretty = displayName(name);
    await this.db.update(s.members).set({ name: pretty, nameKey: nameKey(pretty) }).where(eq(s.members.id, memberId));
  }
  async mergeMembers(tabId: string, keepId: string, dropId: string) {
    const exps = await this.db.select().from(s.expenses).where(eq(s.expenses.tabId, tabId));
    for (const e of exps) {
      const owed = { ...e.owed };
      let changed = false;
      if (dropId in owed) {
        owed[keepId] = (owed[keepId] ?? 0) + owed[dropId];
        delete owed[dropId];
        changed = true;
      }
      const payer = e.payerMemberId === dropId ? keepId : e.payerMemberId;
      const creator = e.createdByMemberId === dropId ? keepId : e.createdByMemberId;
      if (changed || payer !== e.payerMemberId || creator !== e.createdByMemberId) {
        await this.db.update(s.expenses).set({ owed, payerMemberId: payer, createdByMemberId: creator }).where(eq(s.expenses.id, e.id));
      }
    }
    await this.db.update(s.settlements).set({ fromMemberId: keepId }).where(and(eq(s.settlements.tabId, tabId), eq(s.settlements.fromMemberId, dropId)));
    await this.db.update(s.settlements).set({ toMemberId: keepId }).where(and(eq(s.settlements.tabId, tabId), eq(s.settlements.toMemberId, dropId)));
    await this.db.delete(s.members).where(eq(s.members.id, dropId));
  }

  async addExpense(e: Omit<ExpenseRow, "id" | "createdAt">) {
    const [r] = await this.db.insert(s.expenses).values({ ...e, id: newId() }).returning();
    return toExpense(r);
  }
  async voidExpense(id: string) {
    await this.db.update(s.expenses).set({ voidedAt: new Date() }).where(eq(s.expenses.id, id));
  }
  async listExpenses(tabId: string) {
    const rows = await this.db
      .select()
      .from(s.expenses)
      .where(and(eq(s.expenses.tabId, tabId), isNull(s.expenses.voidedAt)))
      .orderBy(s.expenses.createdAt);
    return rows.map(toExpense);
  }

  async addSettlement(x: Omit<SettlementRow, "id" | "createdAt">) {
    const [r] = await this.db.insert(s.settlements).values({ ...x, id: newId() }).returning();
    return { ...r, minor: Number(r.minor) };
  }
  async listSettlements(tabId: string) {
    const rows = await this.db.select().from(s.settlements).where(eq(s.settlements.tabId, tabId)).orderBy(s.settlements.createdAt);
    return rows.map((r) => ({ ...r, minor: Number(r.minor) }));
  }

  async createReceipt(r: Omit<Receipt, "id">) {
    const [row] = await this.db.insert(s.receipts).values({ ...r, id: newId() }).returning();
    return toReceipt(row);
  }
  async updateReceipt(id: string, patch: Partial<Omit<Receipt, "id">>) {
    await this.db.update(s.receipts).set(patch).where(eq(s.receipts.id, id));
  }
  async getReceipt(id: string) {
    const [r] = await this.db.select().from(s.receipts).where(eq(s.receipts.id, id));
    return r ? toReceipt(r) : null;
  }
  async getReceiptByPollMessage(messageId: string) {
    const [r] = await this.db
      .select()
      .from(s.receipts)
      .where(sql`${s.receipts.pollMessageIds} @> ${JSON.stringify([messageId])}::jsonb`);
    return r ? toReceipt(r) : null;
  }
  async getOpenReceipt(tabId: string) {
    const [r] = await this.db
      .select()
      .from(s.receipts)
      .where(and(eq(s.receipts.tabId, tabId), eq(s.receipts.status, "claiming")))
      .orderBy(desc(s.receipts.createdAt))
      .limit(1);
    return r ? toReceipt(r) : null;
  }

  async logTurn(t: { channel: string; chatRef: string; direction: "in" | "out"; text: string }) {
    await this.db.insert(s.turns).values(t);
  }
  async recentTurns(limit: number) {
    const rows = await this.db.select().from(s.turns).orderBy(desc(s.turns.id)).limit(limit);
    return rows.map((r) => ({ channel: r.channel, chatRef: r.chatRef, direction: r.direction as "in" | "out", text: r.text, createdAt: r.createdAt }));
  }

  async logLlmCall(c: LlmCall) {
    await this.db.insert(s.llmCalls).values({
      purpose: c.purpose,
      model: c.model,
      latencyMs: c.latencyMs,
      completionTokens: c.completionTokens,
      tokensPerSec: c.tokensPerSec,
      ok: c.ok,
    });
  }
  async lastLlmCall() {
    const [r] = await this.db.select().from(s.llmCalls).where(eq(s.llmCalls.ok, true)).orderBy(desc(s.llmCalls.id)).limit(1);
    return r ?? null;
  }

  async saveMessageRef(messageId: string, chatId: string, kind: string, ref: Record<string, unknown>) {
    await this.db.insert(s.messageRefs).values({ messageId, chatId, kind, ref }).onConflictDoNothing();
  }
  async getMessageRef(messageId: string) {
    const [r] = await this.db.select().from(s.messageRefs).where(eq(s.messageRefs.messageId, messageId));
    return r ? { chatId: r.chatId, kind: r.kind, ref: r.ref } : null;
  }

  async latestMessageRef(chatId: string, kind: string, match: Record<string, unknown>) {
    const [r] = await this.db
      .select({ id: s.messageRefs.messageId })
      .from(s.messageRefs)
      .where(and(eq(s.messageRefs.chatId, chatId), eq(s.messageRefs.kind, kind), sql`${s.messageRefs.ref} @> ${JSON.stringify(match)}::jsonb`))
      .orderBy(desc(s.messageRefs.createdAt))
      .limit(1);
    return r?.id ?? null;
  }

  async stats() {
    const [r] = await this.db.execute<{ tabs: number; people: number; expenses: number; settlements: number }>(sql`
      select
        (select count(*) from tabs where kind <> 'demo')::int as tabs,
        (select count(*) from people where channel = 'linq')::int as people,
        (select count(*) from expenses e join tabs t on t.id = e.tab_id where t.kind <> 'demo' and e.voided_at is null)::int as expenses,
        (select count(*) from settlements x join tabs t on t.id = x.tab_id where t.kind <> 'demo')::int as settlements
    `).then((res) => res.rows);
    return r;
  }
}

let cached: PgStore | null = null;
export function getStore(): PgStore {
  cached ??= PgStore.fromEnv();
  return cached;
}
