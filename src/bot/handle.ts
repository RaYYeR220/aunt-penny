import { convertMinor, formatMoney, isCurrency, toMinor, type Currency } from "@/lib/money";
import { splitEqual, splitItems } from "@/lib/ledger/split";
import { balances, minTransfers, naiveTransferCount } from "@/lib/ledger/settle";
import { nameKey } from "@/store/ids";
import type { ExpenseRow, Member, PayHandle, Tab } from "@/store/types";
import { copy } from "./copy";
import { parseIntent, quickIntent, type Intent, type NluContext } from "./nlu";
import type { Deps, Inbound, InboundMessage, InboundVote, OutboundAction } from "./types";

const COUNTRY_CURRENCY: Record<string, Currency> = { "48": "PLN", "1": "USD", "44": "GBP" };
const EURO_CODES = ["30", "31", "32", "33", "34", "351", "352", "353", "356", "357", "358", "370", "371", "372", "385", "386", "39", "421", "43", "49"];

export function currencyForCountry(country: string | null | undefined): Currency {
  if (!country) return "USD";
  if (COUNTRY_CURRENCY[country]) return COUNTRY_CURRENCY[country];
  return EURO_CODES.includes(country) ? "EUR" : "USD";
}

const PLACEHOLDER = /^Friend \d+$/;
const isPlaceholder = (m: Member) => PLACEHOLDER.test(m.name);

type Ctx = {
  inb: InboundMessage;
  deps: Deps;
  tab: Tab | null;
  members: Member[];
  me: Member | null;
  out: OutboundAction[];
};

export async function handle(inb: Inbound, deps: Deps): Promise<OutboundAction[]> {
  if (!(await deps.store.claimEvent(inb.eventId, inb.type))) return [];
  if (inb.type === "poll_vote") return handleVote(inb, deps);
  return handleMessage(inb, deps);
}

async function handleMessage(inb: InboundMessage, deps: Deps): Promise<OutboundAction[]> {
  const { store } = deps;
  const text = inb.text.trim();
  if (!text && inb.images.length === 0) return [];

  const chat = await store.upsertChat({ id: inb.chatId, channel: inb.channel, isGroup: inb.isGroup, activeTabId: null });
  const person = await store.upsertPerson({ hash: inb.sender.hash, channel: inb.channel, handle: inb.sender.handle ?? null, directChatId: inb.isGroup ? null : inb.chatId });

  let tab = chat.activeTabId ? await store.getTab(chat.activeTabId) : null;
  const out: OutboundAction[] = [];

  // A group chat gets its own tab the first time anyone speaks, seeded with everyone in the chat.
  if (!tab && inb.isGroup) {
    tab = await store.createTab({ name: "Group tab", baseCurrency: currencyForCountry(inb.sender.country), kind: "group" });
    await store.setChatTab(inb.chatId, tab.id);
    const seeded = deps.participants ? await deps.participants(inb.chatId).catch(() => []) : [];
    let n = 0;
    for (const p of seeded) {
      if (p.hash === inb.sender.hash) continue;
      await store.upsertPerson({ hash: p.hash, channel: inb.channel, handle: p.handle });
      await store.ensureMember(tab.id, `Friend ${++n}`, "group", p.hash);
    }
    out.push({ kind: "text", text: copy.introGroup() });
  }

  let members = tab ? await store.listMembers(tab.id) : [];
  let me = tab ? members.find((m) => (inb.actAs ? m.id === inb.actAs : m.personHash === person.hash)) ?? null : null;
  // A web visitor speaks only as the member their own browser holds (the route binds it first).
  if (inb.actAs && (!me || me.personHash !== person.hash)) return [];
  if (tab && !me && person.displayName) {
    me = await store.ensureMember(tab.id, person.displayName, inb.isGroup ? "group" : "sms", person.hash);
    members = await store.listMembers(tab.id);
  }

  const ctx: Ctx = { inb, deps, tab, members, me, out };

  if (inb.images.length > 0) {
    await onReceipt(ctx, inb.images[0]);
    return out;
  }

  const quick = quickIntent(text);
  if (quick?.kind === "start") {
    if (inb.isGroup) {
      if (!out.length) out.push({ kind: "text", text: copy.introGroup() });
    } else if (!person.displayName) out.push({ kind: "text", text: copy.introDirect() });
    else out.push({ kind: "text", text: `${copy.niceToMeet(person.displayName).replace("Lovely to meet you", "Hello again")}\n${copy.startHint()}` });
    return out;
  }
  if (quick?.kind === "join") {
    await onJoin(ctx, quick.code, quick.key);
    return out;
  }

  // In a direct chat, a bare name right after Penny asked for it is the answer.
  if (!quick && !inb.isGroup && !person.displayName && /^[\p{L}][\p{L}' -]{0,30}$/u.test(text) && text.split(/\s+/).length <= 2) {
    await onSetName(ctx, text);
    return out;
  }

  let intent: Intent;
  if (quick) intent = quick as Intent;
  else {
    try {
      intent = await (deps.parse ?? ((t, c) => parseIntent(deps.llm, t, c)))(text, await nluContext(ctx));
    } catch {
      out.push({ kind: "text", text: copy.trouble() });
      return out;
    }
  }

  // From the web page you can log, settle and look, but not change who anyone is.
  if (inb.actAs && ["set_name", "pay_handle", "new_tab", "add_people"].includes(intent.kind)) {
    out.push({ kind: "text", text: "That one needs iMessage: text me from your phone and I'll sort it." });
    return out;
  }

  switch (intent.kind) {
    case "expense":
      await onExpense(ctx, intent, text);
      break;
    case "plan":
      await onPlan(ctx);
      break;
    case "paid":
      await onPaid(ctx, intent);
      break;
    case "set_name":
      await onSetName(ctx, intent.name);
      break;
    case "pay_handle":
      await onPayHandle(ctx, intent.handles);
      break;
    case "new_tab":
      await onNewTab(ctx, intent.name, intent.currency);
      break;
    case "add_people":
      await onAddPeople(ctx, intent.names);
      break;
    case "undo":
      await onUndo(ctx);
      break;
    case "amend":
      await onAmend(ctx, intent);
      break;
    case "list":
      await onList(ctx);
      break;
    case "claims_done":
      await onClaimsDone(ctx);
      break;
    case "help":
      out.push({ kind: "text", text: copy.help() });
      break;
    case "chat":
      // The browser demo is a stand-in group with one visitor typing: never leave them in silence.
      if (!inb.isGroup || intent.addressed || isBrowserDemo(inb)) out.push({ kind: "text", text: copy.fallback() });
      break;
  }
  return out;
}

async function nluContext(ctx: Ctx): Promise<NluContext> {
  const recent: string[] = [];
  if (ctx.tab) {
    const exps = (await ctx.deps.store.listExpenses(ctx.tab.id)).slice(-3);
    const byId = new Map(ctx.members.map((m) => [m.id, m.name]));
    for (const e of exps) recent.push(`${byId.get(e.payerMemberId) ?? "?"} paid ${formatMoney(e.amountMinor, e.currency)} for ${e.description}`);
  }
  return {
    members: ctx.members.filter((m) => !isPlaceholder(m)).map((m) => m.name),
    sender: ctx.me && !isPlaceholder(ctx.me) ? ctx.me.name : null,
    currency: ctx.tab?.baseCurrency ?? currencyForCountry(ctx.inb.sender.country),
    isGroup: ctx.inb.isGroup,
    recent,
    openReceipt: ctx.tab ? !!(await ctx.deps.store.getOpenReceipt(ctx.tab.id)) : false,
  };
}

/** Makes sure the chat has a tab; a direct chat without one gets a fresh shared tab. */
async function ensureTab(ctx: Ctx, name = "Shared tab", currency?: Currency | null): Promise<Tab> {
  if (ctx.tab) return ctx.tab;
  const tab = await ctx.deps.store.createTab({ name, baseCurrency: currency ?? currencyForCountry(ctx.inb.sender.country), kind: "shared" });
  await ctx.deps.store.setChatTab(ctx.inb.chatId, tab.id);
  ctx.tab = tab;
  ctx.members = [];
  ctx.me = null;
  return tab;
}

/** The sender as a member of the current tab, created as "Friend N" if they haven't said their name yet. */
async function ensureMe(ctx: Ctx): Promise<Member> {
  if (ctx.me) return ctx.me;
  const tab = await ensureTab(ctx);
  const person = await ctx.deps.store.getPerson(ctx.inb.sender.hash);
  let name = person?.displayName;
  if (!name) {
    const used = new Set(ctx.members.map((m) => m.name));
    let n = 1;
    while (used.has(`Friend ${n}`)) n++;
    name = `Friend ${n}`;
  }
  ctx.me = await ctx.deps.store.ensureMember(tab.id, name, ctx.inb.isGroup ? "group" : "sms", ctx.inb.sender.hash);
  ctx.members = await ctx.deps.store.listMembers(tab.id);
  return ctx.me;
}

const ME_WORDS = new Set(["me", "i", "myself", "ja", "mnie", "sender"]);

async function resolveMember(ctx: Ctx, name: string): Promise<Member> {
  if (ME_WORDS.has(nameKey(name))) return ensureMe(ctx);
  const key = nameKey(name);
  const found = ctx.members.find((m) => nameKey(m.name) === key) ?? ctx.members.find((m) => nameKey(m.name).startsWith(key) && key.length >= 3);
  if (found) return found;
  const tab = await ensureTab(ctx);
  const m = await ctx.deps.store.ensureMember(tab.id, name, "mention");
  ctx.members = await ctx.deps.store.listMembers(tab.id);
  return m;
}

async function onExpense(ctx: Ctx, intent: Extract<Intent, { kind: "expense" }>, rawText: string) {
  const { store } = ctx.deps;
  const addressed = /\bpenny\b/i.test(rawText);
  if (ctx.inb.isGroup && !addressed && intent.confidence < 0.6 && !isBrowserDemo(ctx.inb)) return; // probably not a shared cost: stay quiet

  const tab = await ensureTab(ctx);
  const me = await ensureMe(ctx);
  // Same amount from the same person minutes after their last entry: a clarification, not a second lunch.
  const recent = await lastOwnExpense(ctx, 15 * 60 * 1000);
  if (recent && recent.amountMinor === toMinor(intent.amount) && (!intent.currency || intent.currency === recent.currency)) {
    await onAmend(ctx, { kind: "amend", amount: null, payer: null, among: intent.among === "all" && intent.except.length === 0 ? null : intent.among, except: intent.except, description: null });
    return;
  }
  const payer = await resolveMember(ctx, intent.payer);

  let among: Member[];
  if (intent.among === "all") {
    among = [...ctx.members];
    if (!among.some((m) => m.id === payer.id)) among.push(payer);
  } else {
    among = [];
    for (const n of intent.among) among.push(await resolveMember(ctx, n));
  }
  const exceptKeys = new Set<string>();
  for (const n of intent.except) exceptKeys.add((await resolveMember(ctx, n)).id);
  among = among.filter((m, i, arr) => !exceptKeys.has(m.id) && arr.findIndex((x) => x.id === m.id) === i);
  if (among.length === 0) among = [payer];

  const expensesSoFar = await store.listExpenses(tab.id);
  let base = tab.baseCurrency;
  const currency: Currency = intent.currency && isCurrency(intent.currency) ? intent.currency : base;
  // The first expense on a fresh tab sets its currency.
  if (expensesSoFar.length === 0 && currency !== base) {
    await store.setTabCurrency(tab.id, currency);
    base = currency;
    tab.baseCurrency = currency;
  }
  const amountMinor = toMinor(intent.amount);
  const rate = currency === base ? 1 : await ctx.deps.fx(currency, base);
  const baseMinor = convertMinor(amountMinor, rate);
  const owedByMember = splitEqual(
    baseMinor,
    among.map((m) => m.id),
  );

  const row = await store.addExpense({
    tabId: tab.id,
    payerMemberId: payer.id,
    amountMinor,
    currency,
    fxRate: rate,
    baseMinor,
    description: cleanDescription(intent.description),
    owed: owedByMember,
    source: ctx.inb.channel === "web" ? "web" : "text",
    sourceRef: ctx.inb.messageId ?? null,
    createdByMemberId: me.id,
  });

  // "Leslie gave me 20" in the same breath: book it as a payback straight away.
  const paidBack: string[] = [];
  for (const p of intent.already_paid ?? []) {
    const from = await resolveMember(ctx, p.from);
    if (from.id === payer.id) continue;
    const minor = Math.min(convertMinor(toMinor(p.amount), rate), owedByMember[from.id] ?? convertMinor(toMinor(p.amount), rate));
    if (minor <= 0) continue;
    await store.addSettlement({ tabId: tab.id, fromMemberId: from.id, toMemberId: payer.id, minor, source: "inline" });
    paidBack.push(copy.alreadyPaid(from.name, formatMoney(minor, base)));
  }

  if (ctx.inb.messageId) ctx.out.push({ kind: "react", messageId: ctx.inb.messageId, reaction: "like" });
  const exceptNames = ctx.members.filter((m) => exceptKeys.has(m.id)).map((m) => m.name);
  const bal = await tabBalances(ctx, tab);
  const lines = [
    copy.expenseLogged({
      payer: label(ctx, payer),
      amount: formatMoney(amountMinor, currency),
      what: row.description,
      count: among.length,
      except: exceptNames,
      converted: currency !== base ? formatMoney(baseMinor, base) : undefined,
    }),
    ...paidBack,
    copy.position(label(ctx, payer), bal[payer.id] ?? 0, base),
  ];
  if (isPlaceholder(me)) lines.push(copy.whoAreYou());
  ctx.out.push({ kind: "text", text: lines.join(" ").replace(". Who's", ".\nWho's") });
  if (intent.then_plan) await onPlan(ctx);

  // Logged from the web page: the group chat hears about it too.
  if (ctx.inb.actAs) {
    for (const chatId of await store.listGroupChats(tab.id)) {
      ctx.out.push({
        kind: "notify",
        chatId,
        text: `${me.name} added ${formatMoney(amountMinor, currency)}${row.description ? ` for ${row.description}` : ""} on the tab page, split ${among.length} ways.`,
      });
    }
  }

  // Shared tabs live in separate direct chats: tell everyone else what changed for them.
  if (tab.kind === "shared") {
    for (const mc of await store.listMemberChats(tab.id)) {
      if (mc.chatId === ctx.inb.chatId) continue;
      const share = owedByMember[mc.memberId];
      if (!share) continue;
      ctx.out.push({
        kind: "notify",
        chatId: mc.chatId,
        text: copy.sharedUpdate({ who: me.name, amount: formatMoney(amountMinor, currency), what: row.description, share: formatMoney(share, base), tab: tab.name }),
      });
    }
  }
}

/** Descriptions are shown to other people, sometimes in their own threads: no links, no long text. */
export function cleanDescription(d: string): string {
  return d
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, "")
    .replace(/\b\S+\.(?:com|net|org|io|ly|me|app|xyz|pl|co)\b\S*/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}

const isBrowserDemo = (inb: InboundMessage) => inb.channel === "web" && inb.chatId.startsWith("web:");

/** In a one-to-one thread Penny talks to you, not about you: "You → Noah", "Noah → you". */
function label(ctx: Pick<Ctx, "inb" | "me">, member: Pick<Member, "id" | "name"> | undefined, start = true): string {
  if (!member) return "?";
  if (!ctx.inb.isGroup && ctx.me && member.id === ctx.me.id) return start ? "You" : "you";
  return member.name;
}

async function tabBalances(ctx: Ctx, tab: Tab) {
  const [exps, sets] = await Promise.all([ctx.deps.store.listExpenses(tab.id), ctx.deps.store.listSettlements(tab.id)]);
  return balances(
    exps.map((e) => ({ id: e.id, payer: e.payerMemberId, owed: e.owed })),
    sets.map((s) => ({ from: s.fromMemberId, to: s.toMemberId, minor: s.minor })),
  );
}

export function payLink(handles: PayHandle[] | undefined, amountMinor: number, c: Currency): string | undefined {
  if (!handles?.length) return undefined;
  const h = handles[0];
  const amount = (amountMinor / 100).toFixed(2);
  switch (h.kind) {
    case "revolut":
      return `revolut.me/${h.value.replace(/^@/, "")}`;
    case "paypal":
      return `paypal.me/${h.value.replace(/^@/, "").replace(/^paypal\.me\//i, "")}/${amount}${c}`;
    case "venmo":
      return `venmo.com/u/${h.value.replace(/^@/, "")}`;
    case "cashapp":
      return `cash.app/$${h.value.replace(/^\$/, "")}/${amount}`;
    case "iban":
      return `IBAN ${h.value}`;
    case "blik":
      return `BLIK to ${h.value}`;
    default:
      return h.value;
  }
}

async function onPlan(ctx: Ctx) {
  const { store } = ctx.deps;
  const tab = ctx.tab;
  if (!tab) {
    ctx.out.push({ kind: "text", text: copy.emptyTab() });
    return;
  }
  const exps = await store.listExpenses(tab.id);
  if (exps.length === 0) {
    ctx.out.push({ kind: "text", text: copy.emptyTab() });
    return;
  }
  const bal = await tabBalances(ctx, tab);
  const plan = minTransfers(bal);
  if (plan.length === 0) {
    ctx.out.push({ kind: "text", text: copy.square() });
    return;
  }
  const byId = new Map(ctx.members.map((m) => [m.id, m]));
  const total = exps.reduce((a, e) => a + e.baseMinor, 0);
  const naive = naiveTransferCount(exps.map((e) => ({ id: e.id, payer: e.payerMemberId, owed: e.owed })));
  ctx.out.push({
    kind: "text",
    text: copy.planHeader({ people: ctx.members.length, expenses: exps.length, total: formatMoney(total, tab.baseCurrency), transfers: plan.length, naive }),
  });
  for (const t of plan) {
    const from = byId.get(t.from);
    const to = byId.get(t.to);
    const toPerson = to?.personHash ? await store.getPerson(to.personHash) : null;
    const fromPerson = from?.personHash ? await store.getPerson(from.personHash) : null;
    const link = payLink(toPerson?.payHandles, t.minor, tab.baseCurrency);
    // Pay details are private. Only the person who owes sees them, in their own thread or on their own page;
    // asked in a group, they go to the debtor directly; anyone else sees nothing.
    let pay: string | undefined;
    if (link) {
      const askerOwes = ctx.me?.id === t.from;
      if (askerOwes && !ctx.inb.isGroup) pay = link;
      else if (ctx.inb.isGroup) {
        if (fromPerson?.directChatId) {
          ctx.out.push({ kind: "notify", chatId: fromPerson.directChatId, text: copy.payPrivately(to?.name ?? "?", formatMoney(t.minor, tab.baseCurrency), link) });
          pay = copy.payLinkSent();
        } else pay = copy.payLinkAsk(to?.name ?? "?");
      }
    }
    const line = copy.planLine(label(ctx, from), label(ctx, to, false), formatMoney(t.minor, tab.baseCurrency), pay);
    const mention =
      ctx.inb.isGroup && fromPerson?.handle && from ? { handle: fromPerson.handle, start: 0, length: from.name.length } : undefined;
    ctx.out.push({ kind: "text", text: line, mention, ref: { kind: "transfer", data: { tabId: tab.id, from: t.from, to: t.to, minor: t.minor } } });
  }
}

async function onPaid(ctx: Ctx, intent: Extract<Intent, { kind: "paid" }>) {
  const { store } = ctx.deps;
  if (!ctx.tab) {
    ctx.out.push({ kind: "text", text: copy.emptyTab() });
    return;
  }
  const tab = ctx.tab;
  const from = await resolveMember(ctx, intent.from);
  const to = await resolveMember(ctx, intent.to);
  let minor = intent.amount ? toMinor(intent.amount) : 0;
  if (!minor) {
    const planned = minTransfers(await tabBalances(ctx, tab)).find((t) => t.from === from.id && t.to === to.id);
    if (!planned) {
      ctx.out.push({ kind: "text", text: copy.paidHowMuch(to.name) });
      return;
    }
    minor = planned.minor;
  }
  await store.addSettlement({ tabId: tab.id, fromMemberId: from.id, toMemberId: to.id, minor, source: ctx.inb.channel });
  // Peel a tick onto the plan line this payment settles, so the plan visibly fills up with ticks.
  const planLine = await store.latestMessageRef(ctx.inb.chatId, "transfer", { tabId: tab.id, from: from.id, to: to.id });
  if (planLine) ctx.out.push({ kind: "sticker", messageId: planLine, emoji: "✅" });
  else if (ctx.inb.messageId) ctx.out.push({ kind: "sticker", messageId: ctx.inb.messageId, emoji: "✅" });
  const left = minTransfers(await tabBalances(ctx, tab));
  if (left.length === 0) {
    ctx.out.push({ kind: "text", text: copy.paidLogged(label(ctx, from), label(ctx, to, false), formatMoney(minor, tab.baseCurrency), 0) });
    ctx.out.push({ kind: "text", text: copy.allSquare(), effect: { type: "screen", name: "confetti" } });
  } else {
    ctx.out.push({ kind: "text", text: copy.paidLogged(label(ctx, from), label(ctx, to, false), formatMoney(minor, tab.baseCurrency), left.length) });
  }
}

async function onSetName(ctx: Ctx, rawName: string) {
  const { store } = ctx.deps;
  const reclaimedRef = { value: false };
  const name = rawName.replace(/^(i'?m|i am|call me|it'?s|this is|jestem)\s+/i, "").replace(/[.!]+$/, "").trim();
  if (!name) return;
  await store.setPersonName(ctx.inb.sender.hash, name.slice(0, 32));
  if (ctx.tab) {
    const existing = ctx.members.find((m) => nameKey(m.name) === nameKey(name));
    // A phone number outranks a browser: someone texting from iMessage can take back a name
    // that was only claimed from the tab page.
    let reclaim = false;
    reclaimedRef.value = false;
    if (existing?.personHash && existing.personHash !== ctx.inb.sender.hash && ctx.inb.channel === "linq") {
      reclaim = (await store.getPerson(existing.personHash))?.channel === "web";
    }
    if (ctx.me && isPlaceholder(ctx.me)) {
      if (existing && (!existing.personHash || reclaim)) {
        await store.mergeMembers(ctx.tab.id, existing.id, ctx.me.id);
        await store.bindMember(existing.id, ctx.inb.sender.hash);
        reclaimedRef.value = reclaim;
      } else await store.renameMember(ctx.me.id, name);
    } else if (!ctx.me) {
      if (existing && reclaim) {
        await store.bindMember(existing.id, ctx.inb.sender.hash);
        reclaimedRef.value = true;
      }
      else await store.ensureMember(ctx.tab.id, name, ctx.inb.isGroup ? "group" : "sms", ctx.inb.sender.hash);
    }
  }
  const pretty = name.split(/\s+/).map((w) => w[0].toLocaleUpperCase() + w.slice(1)).join(" ");
  ctx.out.push({ kind: "text", text: ctx.tab || ctx.inb.isGroup ? copy.niceToMeet(pretty) : `${copy.niceToMeet(pretty)}\n${copy.startHint()}` });
  if (reclaimedRef.value) ctx.out.push({ kind: "text", text: copy.reclaimed(pretty) });
}

async function onPayHandle(ctx: Ctx, handles: PayHandle[]) {
  const { store } = ctx.deps;
  const person = await store.getPerson(ctx.inb.sender.hash);
  const merged = [...handles, ...(person?.payHandles ?? []).filter((h) => !handles.some((n) => n.kind === h.kind))].slice(0, 4);
  await store.setPayHandles(ctx.inb.sender.hash, merged);
  const summary = handles.map((h) => (h.kind === "iban" ? "your IBAN" : h.kind === "blik" ? "your BLIK number" : `your ${h.kind[0].toUpperCase()}${h.kind.slice(1)}`)).join(" and ");
  ctx.out.push({ kind: "text", text: copy.payHandleSaved(summary) });
}

async function onNewTab(ctx: Ctx, name: string, currency: Currency | null) {
  const { store, baseUrl } = ctx.deps;
  if (ctx.inb.isGroup && ctx.tab) {
    await store.renameTab(ctx.tab.id, name);
    ctx.out.push({ kind: "text", text: `This chat's tab is now called "${name}".` });
    return;
  }
  const tab = await store.createTab({ name, baseCurrency: currency ?? currencyForCountry(ctx.inb.sender.country), kind: "shared" });
  await store.setChatTab(ctx.inb.chatId, tab.id);
  ctx.tab = tab;
  ctx.members = [];
  ctx.me = null;
  const person = await store.getPerson(ctx.inb.sender.hash);
  if (person?.displayName) await store.ensureMember(tab.id, person.displayName, "sms", person.hash);
  ctx.out.push({ kind: "text", text: copy.newTab(name, tab.code) });
  ctx.out.push({ kind: "link", url: `${baseUrl}/j/${tab.code}?k=${tab.secret}` });
}

/** Short key that must accompany a tab code in an SMS join, so codes alone can't be guessed into. */
export const joinKey = (tab: Pick<Tab, "secret">) => tab.secret.slice(0, 6);

async function onJoin(ctx: Ctx, code: string, key: string | null) {
  const { store } = ctx.deps;
  const tab = await store.getTabByCode(code);
  if (!tab || key !== joinKey(tab)) {
    ctx.out.push({ kind: "text", text: copy.noSuchTab(code) });
    return;
  }
  await store.setChatTab(ctx.inb.chatId, tab.id);
  const person = await store.getPerson(ctx.inb.sender.hash);
  if (!person?.displayName) {
    ctx.out.push({ kind: "text", text: copy.joinedAsk(tab.name) });
    return;
  }
  const member = await store.ensureMember(tab.id, person.displayName, "sms", person.hash);
  ctx.out.push({ kind: "text", text: copy.joined(member.name, tab.name) });
  for (const mc of await store.listMemberChats(tab.id)) {
    if (mc.chatId === ctx.inb.chatId) continue;
    ctx.out.push({ kind: "notify", chatId: mc.chatId, text: copy.someoneJoined(member.name, tab.name) });
  }
}

async function onAddPeople(ctx: Ctx, names: string[]) {
  const added: string[] = [];
  for (const n of names) added.push((await resolveMember(ctx, n)).name);
  ctx.out.push({ kind: "text", text: copy.added(added) });
}

/** The expense this sender most recently put on the tab. */
async function lastOwnExpense(ctx: Ctx, withinMs = Infinity): Promise<ExpenseRow | null> {
  if (!ctx.tab || !ctx.me) return null;
  const exps = await ctx.deps.store.listExpenses(ctx.tab.id);
  const mine = [...exps].reverse().find((e) => e.createdByMemberId === ctx.me!.id);
  if (!mine || Date.now() - mine.createdAt.getTime() > withinMs) return null;
  return mine;
}

async function onAmend(ctx: Ctx, intent: Extract<Intent, { kind: "amend" }>) {
  const { store } = ctx.deps;
  const last = await lastOwnExpense(ctx);
  if (!last || !ctx.tab) {
    ctx.out.push({ kind: "text", text: copy.nothingToAmend() });
    return;
  }
  const tab = ctx.tab;
  const payer = intent.payer ? await resolveMember(ctx, intent.payer) : ctx.members.find((m) => m.id === last.payerMemberId)!;
  let among: Member[];
  if (intent.among === null) among = ctx.members.filter((m) => m.id in last.owed);
  else if (intent.among === "all") among = [...ctx.members];
  else {
    among = [];
    for (const n of intent.among) among.push(await resolveMember(ctx, n));
  }
  const exceptIds = new Set<string>();
  for (const n of intent.except ?? []) exceptIds.add((await resolveMember(ctx, n)).id);
  among = among.filter((m, i, arr) => !exceptIds.has(m.id) && arr.findIndex((x) => x.id === m.id) === i);
  if (among.length === 0) among = [payer];
  const amountMinor = intent.amount ? toMinor(intent.amount) : last.amountMinor;
  const baseMinor = convertMinor(amountMinor, last.fxRate);
  const owed = splitEqual(
    baseMinor,
    among.map((m) => m.id),
  );
  const unchanged =
    payer.id === last.payerMemberId && amountMinor === last.amountMinor && Object.keys(owed).sort().join() === Object.keys(last.owed).sort().join();
  const description = intent.description ? cleanDescription(intent.description) : last.description;
  if (unchanged && description === last.description) {
    ctx.out.push({ kind: "text", text: copy.alreadyThat(formatMoney(last.amountMinor, last.currency), among.length) });
    return;
  }
  await store.voidExpense(last.id);
  await store.addExpense({
    tabId: last.tabId,
    payerMemberId: payer.id,
    amountMinor,
    currency: last.currency,
    fxRate: last.fxRate,
    baseMinor,
    description,
    owed,
    source: last.source,
    sourceRef: ctx.inb.messageId ?? last.sourceRef,
    createdByMemberId: last.createdByMemberId,
  });
  if (ctx.inb.messageId) ctx.out.push({ kind: "react", messageId: ctx.inb.messageId, reaction: "like" });
  const bal = await tabBalances(ctx, tab);
  ctx.out.push({
    kind: "text",
    text: `${copy.amended({ payer: label(ctx, payer), amount: formatMoney(amountMinor, last.currency), what: description, names: among.map((m) => (m.id === ctx.me?.id ? "you" : m.name)) })} ${copy.position(label(ctx, payer), bal[payer.id] ?? 0, tab.baseCurrency)}`,
  });
}

async function onUndo(ctx: Ctx) {
  const { store } = ctx.deps;
  if (!ctx.tab) {
    ctx.out.push({ kind: "text", text: copy.nothingToUndo() });
    return;
  }
  const exps = await store.listExpenses(ctx.tab.id);
  // Only your own entries: nobody quietly deletes someone else's expense.
  const mine = [...exps].reverse().find((e) => ctx.me && e.createdByMemberId === ctx.me.id);
  if (!mine) {
    ctx.out.push({ kind: "text", text: copy.nothingToUndo() });
    return;
  }
  await store.voidExpense(mine.id);
  ctx.out.push({ kind: "text", text: copy.undone(`${formatMoney(mine.amountMinor, mine.currency)}${mine.description ? ` for ${mine.description}` : ""}`) });
}

async function onList(ctx: Ctx) {
  if (!ctx.tab) {
    ctx.out.push({ kind: "text", text: copy.emptyTab() });
    return;
  }
  const exps = (await ctx.deps.store.listExpenses(ctx.tab.id)).slice(-10);
  if (!exps.length) {
    ctx.out.push({ kind: "text", text: copy.emptyTab() });
    return;
  }
  const byId = new Map(ctx.members.map((m) => [m.id, m.name]));
  const lines = exps.map((e: ExpenseRow) => `• ${byId.get(e.payerMemberId) ?? "?"}: ${formatMoney(e.amountMinor, e.currency)}${e.description ? ` ${e.description}` : ""}`);
  ctx.out.push({ kind: "text", text: [copy.listHeader(exps.length), ...lines].join("\n") });
}

// ---------- receipts ----------

const MAX_POLL_OPTIONS = 12;

async function onReceipt(ctx: Ctx, imageUrl: string) {
  const { store } = ctx.deps;
  if (!ctx.deps.readReceipt) {
    ctx.out.push({ kind: "text", text: copy.receiptUnreadable() });
    return;
  }
  let reading;
  try {
    reading = await ctx.deps.readReceipt(imageUrl);
  } catch {
    ctx.out.push({ kind: "text", text: copy.receiptUnreadable() });
    return;
  }
  if (!reading.items.length || reading.totalMinor <= 0) {
    ctx.out.push({ kind: "text", text: copy.receiptUnreadable() });
    return;
  }
  const tab = await ensureTab(ctx, "Shared tab", reading.currency);
  const me = await ensureMe(ctx);
  const currency = reading.currency ?? tab.baseCurrency;
  const items = reading.items.slice(0, MAX_POLL_OPTIONS * 2);
  const receipt = await store.createReceipt({
    tabId: tab.id,
    chatId: ctx.inb.chatId,
    payerMemberId: me.id,
    merchant: reading.merchant,
    currency,
    items: items.map((i) => ({ ...i, claimants: [] })),
    totalMinor: reading.totalMinor,
    pollMessageIds: [],
    optionMap: {},
    status: "claiming",
    expenseId: null,
  });
  if (ctx.inb.messageId) ctx.out.push({ kind: "react", messageId: ctx.inb.messageId, reaction: "emphasize" });
  ctx.out.push({ kind: "text", text: copy.receiptOpen({ merchant: reading.merchant, items: items.length, total: formatMoney(reading.totalMinor, currency) }) });
  const itemSum = items.reduce((a, i) => a + i.minor, 0);
  if (Math.abs(itemSum - reading.totalMinor) > Math.max(2, reading.totalMinor * 0.01)) {
    ctx.out.push({ kind: "text", text: copy.receiptMismatch(formatMoney(itemSum, currency), formatMoney(reading.totalMinor, currency)) });
  }
  for (let start = 0; start < items.length; start += MAX_POLL_OPTIONS) {
    const chunk = items.slice(start, start + MAX_POLL_OPTIONS);
    if (chunk.length < 2) break;
    ctx.out.push({
      kind: "poll",
      options: chunk.map((i) => `${i.name} · ${formatMoney(i.minor, currency)}`),
      ref: { kind: "receipt_poll", data: { receiptId: receipt.id, firstItem: start } },
    });
  }
}

async function handleVote(inb: InboundVote, deps: Deps): Promise<OutboundAction[]> {
  const { store } = deps;
  const ref = await store.getMessageRef(inb.pollMessageId);
  if (!ref || ref.kind !== "receipt_poll" || ref.chatId !== inb.chatId) return []; // votes only count in the chat that holds the poll
  const receipt = await store.getReceipt(String(ref.ref.receiptId));
  if (!receipt || receipt.status !== "claiming") return [];
  // The channel stores option id -> item index when it sends the poll.
  const options = (ref.ref.options ?? {}) as Record<string, number>;
  const itemIndex = options[inb.optionId];
  if (itemIndex === undefined) return [];
  const person = await store.upsertPerson({ hash: inb.sender.hash, channel: inb.channel, handle: inb.sender.handle ?? null });
  let member = await store.findMemberByPerson(receipt.tabId, person.hash);
  if (!member) {
    const members = await store.listMembers(receipt.tabId);
    const used = new Set(members.map((m) => m.name));
    let n = 1;
    while (used.has(`Friend ${n}`)) n++;
    member = await store.ensureMember(receipt.tabId, person.displayName ?? `Friend ${n}`, "group", person.hash);
  }
  const items = receipt.items.map((it, i) => {
    if (i !== itemIndex) return it;
    const set = new Set(it.claimants);
    if (inb.added) set.add(member!.id);
    else set.delete(member!.id);
    return { ...it, claimants: [...set] };
  });
  await store.updateReceipt(receipt.id, { items });
  return [] as OutboundAction[];
}

async function onClaimsDone(ctx: Ctx) {
  const { store } = ctx.deps;
  if (!ctx.tab) {
    ctx.out.push({ kind: "text", text: copy.noOpenReceipt() });
    return;
  }
  const receipt = await store.getOpenReceipt(ctx.tab.id);
  if (!receipt) {
    ctx.out.push({ kind: "text", text: copy.noOpenReceipt() });
    return;
  }
  await closeReceipt(ctx, receipt.id);
}

export async function closeReceipt(ctx: Pick<Ctx, "deps" | "out" | "tab">, receiptId: string) {
  const { store } = ctx.deps;
  const receipt = await store.getReceipt(receiptId);
  if (!receipt || !ctx.tab) return;
  const tab = ctx.tab;
  const members = await store.listMembers(tab.id);
  const everyone = members.map((m) => m.id);
  const itemSum = receipt.items.reduce((a, i) => a + i.minor, 0);
  const shares = splitItems(
    receipt.items.map((i) => ({ minor: i.minor, claimants: i.claimants })),
    everyone,
    receipt.totalMinor - itemSum,
  );
  const rate = receipt.currency === tab.baseCurrency ? 1 : await ctx.deps.fx(receipt.currency, tab.baseCurrency);
  const owed: Record<string, number> = {};
  let baseTotal = 0;
  for (const [id, minor] of Object.entries(shares)) {
    owed[id] = convertMinor(minor, rate);
    baseTotal += owed[id];
  }
  const expense = await store.addExpense({
    tabId: tab.id,
    payerMemberId: receipt.payerMemberId,
    amountMinor: receipt.totalMinor,
    currency: receipt.currency,
    fxRate: rate,
    baseMinor: baseTotal,
    description: receipt.merchant ? `receipt, ${receipt.merchant}` : "receipt",
    owed,
    source: "receipt",
    sourceRef: receipt.id,
    createdByMemberId: receipt.payerMemberId,
  });
  await store.updateReceipt(receipt.id, { status: "done", expenseId: expense.id });
  const byId = new Map(members.map((m) => [m.id, m.name]));
  const lines = Object.entries(shares)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([id, v]) => `• ${byId.get(id) ?? "?"}: ${formatMoney(v, receipt.currency)}`);
  ctx.out.push({ kind: "text", text: copy.receiptClosed(lines) });
}
