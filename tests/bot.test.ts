import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { handle } from "@/bot/handle";
import type { Intent, NluContext } from "@/bot/nlu";
import type { Deps, InboundMessage, OutboundAction } from "@/bot/types";
import { MemoryStore } from "@/store/memory";
import { redact, verifyStandardWebhook } from "@/channels/verify";
import { toInbound } from "@/channels/linq";

process.env.PERSON_HASH_SECRET = "test-secret";

/** Scripted intent parser: maps exact message text to an intent. */
function scripted(map: Record<string, Intent | ((ctx: NluContext) => Intent)>) {
  return async (text: string, ctx: NluContext): Promise<Intent> => {
    const hit = map[text];
    if (!hit) return { kind: "chat", addressed: false };
    return typeof hit === "function" ? hit(ctx) : hit;
  };
}

let store: MemoryStore;
let n = 0;
const ev = () => `evt_${++n}`;

function deps(parse: Deps["parse"], extra: Partial<Deps> = {}): Deps {
  return {
    store,
    llm: { complete: async () => ({ text: "{}", call: { purpose: "x", model: "m", latencyMs: 1, completionTokens: 1, tokensPerSec: 1, ok: true } }) },
    parse,
    fx: async (from, to) => (from === "EUR" && to === "PLN" ? 4.25 : 1),
    baseUrl: "https://example.test",
    phoneNumber: "+15550001111",
    ...extra,
  };
}

const msg = (o: Partial<InboundMessage> & { text: string; who: string }): InboundMessage => ({
  type: "message",
  eventId: o.eventId ?? ev(),
  channel: "linq",
  chatId: o.chatId ?? "group-1",
  isGroup: o.isGroup ?? true,
  sender: { hash: `u_${o.who}`, handle: `+4860000${o.who.length}`, country: "48" },
  messageId: o.messageId ?? `m_${n}`,
  text: o.text,
  images: [],
});

const texts = (a: OutboundAction[]) => a.filter((x): x is Extract<OutboundAction, { kind: "text" }> => x.kind === "text").map((x) => x.text);

beforeEach(() => {
  store = new MemoryStore();
});

describe("group chat", () => {
  const parse = scripted({
    "I'm Tomek": { kind: "set_name", name: "Tomek" },
    "I'm Kasia": { kind: "set_name", name: "Kasia" },
    "I'm Marta": { kind: "set_name", name: "Marta" },
    "I'm Yehor": { kind: "set_name", name: "Yehor" },
    "paid 312 for carp and wine, everyone except Marta": {
      kind: "expense", payer: "me", amount: 312, currency: null, description: "carp and wine", among: "all", except: ["Marta"], confidence: 0.95,
    },
    "Kasia got the tree, 180": { kind: "expense", payer: "Kasia", amount: 180, currency: null, description: "the tree", among: "all", except: [], confidence: 0.9 },
    "lol I paid 40 for my haircut": { kind: "expense", payer: "me", amount: 40, currency: null, description: "haircut", among: ["me"], except: [], confidence: 0.3 },
    "see you at 7": { kind: "chat", addressed: false },
  });

  async function introduce(d: Deps) {
    for (const who of ["Tomek", "Kasia", "Marta", "Yehor"]) await handle(msg({ who, text: `I'm ${who}` }), d);
  }

  it("introduces itself once, learns names, logs an expense with an exception", async () => {
    const d = deps(parse);
    const first = await handle(msg({ who: "Tomek", text: "I'm Tomek" }), d);
    expect(texts(first)[0]).toMatch(/Aunt Penny/);
    for (const who of ["Kasia", "Marta", "Yehor"]) await handle(msg({ who, text: `I'm ${who}` }), d);

    const out = await handle(msg({ who: "Tomek", text: "paid 312 for carp and wine, everyone except Marta" }), d);
    expect(out.some((a) => a.kind === "react")).toBe(true);
    expect(texts(out)[0]).toContain("Tomek paid 312 zł for carp and wine, split 3 ways (not Marta)");
    expect(texts(out)[0]).toContain("Tomek is owed 208 zł overall");
  });

  it("ignores duplicate deliveries of the same event", async () => {
    const d = deps(parse);
    await introduce(d);
    const m = msg({ who: "Tomek", text: "paid 312 for carp and wine, everyone except Marta", eventId: "dup-1" });
    await handle(m, d);
    expect(await handle({ ...m }, d)).toEqual([]);
    const tabId = (await store.getChat("group-1"))!.activeTabId!;
    expect(await store.listExpenses(tabId)).toHaveLength(1);
  });

  it("stays quiet on chatter and unlikely private purchases", async () => {
    const d = deps(parse);
    await introduce(d);
    expect(await handle(msg({ who: "Kasia", text: "see you at 7" }), d)).toEqual([]);
    expect(await handle(msg({ who: "Kasia", text: "lol I paid 40 for my haircut" }), d)).toEqual([]);
  });

  it("plans the fewest transfers, ticks payments off, and celebrates when square", async () => {
    const d = deps(
      scripted({
        ...Object.fromEntries(["Tomek", "Kasia", "Marta", "Yehor"].map((w) => [`I'm ${w}`, { kind: "set_name", name: w } as Intent])),
        "paid 312 for carp and wine, everyone except Marta": {
          kind: "expense", payer: "me", amount: 312, currency: null, description: "carp and wine", among: "all", except: ["Marta"], confidence: 0.95,
        },
        "Kasia got the tree, 180": { kind: "expense", payer: "Kasia", amount: 180, currency: null, description: "the tree", among: "all", except: [], confidence: 0.9 },
        "I paid Tomek back": { kind: "paid", from: "me", to: "Tomek", amount: null },
      }),
    );
    await introduce(d);
    await handle(msg({ who: "Tomek", text: "paid 312 for carp and wine, everyone except Marta" }), d);
    await handle(msg({ who: "Kasia", text: "Kasia got the tree, 180" }), d);

    const plan = await handle(msg({ who: "Marta", text: "who owes what?" }), d);
    const lines = texts(plan);
    expect(lines[0]).toMatch(/2 expenses, 492 zł, 4 people/);
    const transfers = plan.filter((a) => a.kind === "text" && a.ref?.kind === "transfer");
    expect(transfers.length).toBe(3);
    // Every debtor line @mentions the debtor in a group.
    expect(transfers.every((a) => a.kind === "text" && a.mention)).toBe(true);

    // Simulate the channel remembering the plan lines.
    let id = 0;
    for (const t of transfers) if (t.kind === "text" && t.ref) await store.saveMessageRef(`plan_${id++}`, "group-1", t.ref.kind, t.ref.data);

    // Everyone pays what the plan says.
    let last: OutboundAction[] = [];
    for (const t of transfers) {
      if (t.kind !== "text") continue;
      const [fromName, rest] = t.text.split(" → ");
      const toName = rest.split(":")[0];
      const pay = scripted({ [`I paid ${toName} back`]: { kind: "paid", from: "me", to: toName, amount: null } });
      last = await handle(msg({ who: fromName, text: `I paid ${toName} back` }), { ...d, parse: pay });
      expect(last.some((a) => a.kind === "sticker" && a.messageId.startsWith("plan_"))).toBe(true);
    }
    const party = last.find((a) => a.kind === "text" && a.effect);
    expect(party && party.kind === "text" && party.effect?.name).toBe("confetti");
    expect(texts(await handle(msg({ who: "Marta", text: "who owes what?" }), d))[0]).toMatch(/square/);
  });

  it("labels an unknown sender as Friend N and merges them when they say their name", async () => {
    const d = deps(
      scripted({
        "paid 50 for parking": { kind: "expense", payer: "me", amount: 50, currency: null, description: "parking", among: "all", except: [], confidence: 0.9 },
        "I'm Ola": { kind: "set_name", name: "Ola" },
      }),
    );
    const out = await handle(msg({ who: "Ola", text: "paid 50 for parking" }), d);
    expect(texts(out).join("\n")).toMatch(/Friend 1 paid 50 zł/);
    expect(texts(out).join("\n")).toMatch(/Who's this/);
    await handle(msg({ who: "Ola", text: "I'm Ola" }), d);
    const tabId = (await store.getChat("group-1"))!.activeTabId!;
    const members = await store.listMembers(tabId);
    expect(members.map((m) => m.name)).toContain("Ola");
    expect(members.map((m) => m.name)).not.toContain("Friend 1");
  });

  it("converts a foreign-currency expense at the ECB rate", async () => {
    const d = deps(
      scripted({
        "I'm Tomek": { kind: "set_name", name: "Tomek" },
        "I'm Kasia": { kind: "set_name", name: "Kasia" },
        "paid 120 zł for fuel": { kind: "expense", payer: "me", amount: 120, currency: "PLN", description: "fuel", among: "all", except: [], confidence: 0.9 },
        "paid €40 for the ski pass": { kind: "expense", payer: "me", amount: 40, currency: "EUR", description: "the ski pass", among: "all", except: [], confidence: 0.9 },
      }),
    );
    await handle(msg({ who: "Tomek", text: "I'm Tomek" }), d);
    await handle(msg({ who: "Kasia", text: "I'm Kasia" }), d);
    await handle(msg({ who: "Tomek", text: "paid 120 zł for fuel" }), d);
    const out = await handle(msg({ who: "Kasia", text: "paid €40 for the ski pass" }), d);
    expect(texts(out)[0]).toContain("Kasia paid €40 for the ski pass, split 2 ways, 170 zł on the tab");
  });
});

describe("shared tab by code (direct chats)", () => {
  it("opens a tab, lets a friend join by code, and tells others about new expenses", async () => {
    const d = deps(
      scripted({
        "new tab Christmas Eve": { kind: "new_tab", name: "Christmas Eve", currency: null },
        "paid 200 for groceries": { kind: "expense", payer: "me", amount: 200, currency: null, description: "groceries", among: "all", except: [], confidence: 0.9 },
      }),
    );
    const a = (t: string, o: Partial<InboundMessage> = {}) => handle(msg({ who: "Anna", chatId: "dm-anna", isGroup: false, text: t, ...o }), d);
    const b = (t: string) => handle(msg({ who: "Bartek", chatId: "dm-bartek", isGroup: false, text: t }), d);

    expect(texts(await a("START"))[0]).toMatch(/What should I call you/);
    expect(texts(await a("Anna"))[0]).toMatch(/Lovely to meet you, Anna/);
    const opened = await a("new tab Christmas Eve");
    const code = texts(opened)[0].match(/code is ([A-Z]+-\d{4})/)![1];
    expect(opened.some((x) => x.kind === "link" && x.url.includes(`/j/${code}`))).toBe(true);
    const tab = (await store.getTabByCode(code))!;

    expect(texts(await b(`JOIN ${code}`))[0]).toMatch(/invite link/); // the code alone is not enough
    expect(texts(await b(`JOIN ${code} ${tab.secret.slice(0, 6)}`))[0]).toMatch(/What should I call you/);
    expect(texts(await b("Bartek"))[0]).toMatch(/Bartek/);

    const out = await a("paid 200 for groceries");
    const note = out.find((x) => x.kind === "notify");
    expect(note && note.kind === "notify" && note.chatId).toBe("dm-bartek");
    expect(note && note.kind === "notify" && note.text).toMatch(/Your share: 100 zł/);
  });
});

describe("descriptions", () => {
  it("strips links before they reach other people's threads", async () => {
    const { cleanDescription } = await import("@/bot/handle");
    expect(cleanDescription("pizza https://evil.example/x and www.spam.com")).toBe("pizza and");
    expect(cleanDescription("gift from shop.pl/promo")).toBe("gift from");
  });
});

describe("webhook plumbing", () => {
  const secret = "whsec_" + Buffer.from("supersecretkey123").toString("base64");
  const sign = (id: string, ts: number, body: string) =>
    "v1," + createHmac("sha256", Buffer.from("supersecretkey123")).update(`${id}.${ts}.${body}`).digest("base64");

  it("verifies Standard Webhooks signatures and rejects stale or forged ones", () => {
    const body = JSON.stringify({ hello: "world" });
    const now = 1_800_000_000;
    const h = (sig: string, ts = now) => new Headers({ "webhook-id": "msg_1", "webhook-timestamp": String(ts), "webhook-signature": sig });
    expect(verifyStandardWebhook(body, h(sign("msg_1", now, body)), secret, now)).toBe(true);
    expect(verifyStandardWebhook(body, h("v1,AAAA" + sign("msg_1", now, body).slice(7)), secret, now)).toBe(false);
    expect(verifyStandardWebhook(body, h(sign("msg_1", now - 301, body), now - 301), secret, now)).toBe(false);
    expect(verifyStandardWebhook(body + " ", h(sign("msg_1", now, body)), secret, now)).toBe(false);
  });

  it("drops Penny's own outbound echoes and maps poll votes", () => {
    expect(
      toInbound({ event_id: "e1", event_type: "message.received", data: { direction: "outbound", chat: { id: "c" }, sender_handle: { handle: "+1555" }, parts: [] } }),
    ).toBeNull();
    const vote = toInbound({
      event_id: "e2",
      event_type: "poll.vote.added",
      data: { direction: "inbound", chat: { id: "c", is_group: true }, sender_handle: { handle: "+48600" }, message_id: "poll1", option_id: "opt1" },
    });
    expect(vote).toMatchObject({ type: "poll_vote", pollMessageId: "poll1", optionId: "opt1", added: true });
  });

  it("redacts pay links and @handles", () => {
    expect(redact("my revolut is @tomek_w, or revolut.me/tomek_w")).toBe("my revolut is [handle], or [pay link]");
  });

  it("redacts phones, emails and IBANs", () => {
    expect(redact("call +48 600 123 456 or a@b.co, IBAN PL61 1090 1014 0000 0712 1981 2874")).toBe("call [phone] or [email], IBAN [iban]");
  });
});

describe("receipts", () => {
  it("turns a receipt into a poll, records votes, and splits with the service charge spread pro rata", async () => {
    const d = deps(
      scripted({
        "I'm Kasia": { kind: "set_name", name: "Kasia" },
        "I'm Tomek": { kind: "set_name", name: "Tomek" },
      }),
      {
        readReceipt: async () => ({
          merchant: "Bistro",
          currency: "PLN",
          items: [
            { name: "Pierogi", minor: 3600 },
            { name: "Karp", minor: 6400 },
          ],
          totalMinor: 11000, // 1000 of service on top of 10000 of food
        }),
      },
    );
    await handle(msg({ who: "Kasia", text: "I'm Kasia" }), d);
    await handle(msg({ who: "Tomek", text: "I'm Tomek" }), d);
    const out = await handle({ ...msg({ who: "Kasia", text: "" }), images: ["https://example.test/r.jpg"] }, d);
    const poll = out.find((a) => a.kind === "poll");
    expect(poll && poll.kind === "poll" && poll.options).toEqual(["Pierogi · 36 zł", "Karp · 64 zł"]);
    expect(texts(out).join("\n")).toMatch(/spread the difference/);

    // The channel stores option ids for the poll it sent.
    await store.saveMessageRef("poll-1", "group-1", "receipt_poll", { ...(poll as { ref: { data: Record<string, unknown> } }).ref.data, options: { o0: 0, o1: 1 } });
    const vote = (who: string, optionId: string) =>
      handle({ type: "poll_vote", eventId: ev(), channel: "linq", chatId: "group-1", isGroup: true, sender: { hash: `u_${who}` }, pollMessageId: "poll-1", optionId, added: true }, d);
    await vote("Kasia", "o0");
    await vote("Tomek", "o1");
    // A vote from another chat for the same poll is ignored.
    await handle({ type: "poll_vote", eventId: ev(), channel: "linq", chatId: "other", isGroup: true, sender: { hash: "u_Kasia" }, pollMessageId: "poll-1", optionId: "o1", added: true }, d);

    const done = await handle(msg({ who: "Kasia", text: "done" }), d);
    expect(texts(done)[0]).toMatch(/Tomek: 70,40 zł/); // 6400 + 64% of 1000
    expect(texts(done)[0]).toMatch(/Kasia: 39,60 zł/); // 3600 + 36% of 1000
  });
});

describe("tab page (web) participation", () => {
  it("lets a member without iMessage log an expense and tells the group chat", async () => {
    const d = deps(
      scripted({
        "I'm Kasia": { kind: "set_name", name: "Kasia" },
        "I paid 96 for pierogi": { kind: "expense", payer: "me", amount: 96, currency: null, description: "pierogi", among: "all", except: [], confidence: 0.9 },
      }),
    );
    await handle({ ...msg({ who: "Kasia", text: "I'm Kasia" }), channel: "linq" }, d);
    const tabId = (await store.getChat("group-1"))!.activeTabId!;
    const marta = await store.ensureMember(tabId, "Marta", "web", "u_web-marta");
    await store.upsertChat({ id: `tabweb:${tabId}`, channel: "web", isGroup: false, activeTabId: tabId });
    await store.setChatTab(`tabweb:${tabId}`, tabId);

    const out = await handle({ ...msg({ who: "web-marta", text: "I paid 96 for pierogi", chatId: `tabweb:${tabId}`, isGroup: false }), channel: "web", actAs: marta.id }, d);
    expect(texts(out)[0]).toContain("You paid 96 zł for pierogi, split 2 ways");
    const note = out.find((a) => a.kind === "notify");
    expect(note && note.kind === "notify" && note.chatId).toBe("group-1");

    // Speaking as Kasia (bound to her iMessage number) from a browser does nothing.
    const kasia = (await store.listMembers(tabId)).find((m) => m.name === "Kasia")!;
    expect(await handle({ ...msg({ who: "web-marta", text: "I paid 96 for pierogi", chatId: `tabweb:${tabId}`, isGroup: false }), channel: "web", actAs: kasia.id }, d)).toEqual([]);
    // Acting as someone who is not in the tab does nothing.
    expect(await handle({ ...msg({ who: "x", text: "I paid 96 for pierogi", chatId: `tabweb:${tabId}`, isGroup: false }), channel: "web", actAs: "not-a-member" }, d)).toEqual([]);
  });
});

describe("phone outranks browser", () => {
  it("lets someone texting from iMessage reclaim a name a browser took first", async () => {
    const d = deps(scripted({ "I'm Marta": { kind: "set_name", name: "Marta" }, "I'm Kasia": { kind: "set_name", name: "Kasia" } }));
    await handle(msg({ who: "Kasia", text: "I'm Kasia" }), d);
    const tabId = (await store.getChat("group-1"))!.activeTabId!;
    await store.upsertPerson({ hash: "u_browser", channel: "web" });
    const squatted = await store.ensureMember(tabId, "Marta", "web", "u_browser");
    const said = await handle(msg({ who: "Marta", text: "I'm Marta" }), d);
    expect(texts(said).join("\n")).toMatch(/tab page no longer speaks for Marta/);
    const marta = (await store.listMembers(tabId)).find((m) => m.name === "Marta")!;
    expect(marta.id).toBe(squatted.id);
    expect(marta.personHash).toBe("u_Marta");
  });
});

describe("pay details stay private", () => {
  it("never posts a pay link into the group; the debtor gets it in their own thread", async () => {
    const d = deps(
      scripted({
        "I'm Tomek": { kind: "set_name", name: "Tomek" },
        "I'm Kasia": { kind: "set_name", name: "Kasia" },
        "my revolut is @tomek_w": { kind: "pay_handle", handles: [{ kind: "revolut", value: "@tomek_w" }] },
        "paid 100 for wine": { kind: "expense", payer: "me", amount: 100, currency: null, description: "wine", among: "all", except: [], confidence: 0.9 },
      }),
    );
    await handle(msg({ who: "Tomek", text: "I'm Tomek" }), d);
    await handle(msg({ who: "Kasia", text: "I'm Kasia" }), d);
    // Kasia has also texted Penny directly once, so Penny can reach her privately.
    await store.upsertPerson({ hash: "u_Kasia", channel: "linq", directChatId: "dm-kasia" });
    await handle(msg({ who: "Tomek", text: "my revolut is @tomek_w", chatId: "dm-tomek", isGroup: false }), d);
    await handle(msg({ who: "Tomek", text: "paid 100 for wine" }), d);
    const plan = await handle(msg({ who: "Kasia", text: "who owes what?" }), d);
    expect(texts(plan).join("\n")).not.toMatch(/revolut/);
    expect(texts(plan).join("\n")).toMatch(/sent to you privately/);
    const dm = plan.find((a) => a.kind === "notify");
    expect(dm && dm.kind === "notify" && dm.chatId).toBe("dm-kasia");
    expect(dm && dm.kind === "notify" && dm.text).toMatch(/revolut\.me\/tomek_w/);
  });
});

describe("pay details in direct threads", () => {
  it("shows a pay link only to the person who owes it", async () => {
    const d = deps(
      scripted({
        "new tab Ski": { kind: "new_tab", name: "Ski", currency: null },
        "my revolut is @anna": { kind: "pay_handle", handles: [{ kind: "revolut", value: "@anna" }] },
        "paid 300 for the cabin": { kind: "expense", payer: "me", amount: 300, currency: null, description: "the cabin", among: "all", except: [], confidence: 0.9 },
        "who owes what?": { kind: "plan" },
      }),
    );
    const as = (who: string, chatId: string, text: string) => handle(msg({ who, chatId, isGroup: false, text }), d);
    await as("Anna", "dm-anna", "START");
    await as("Anna", "dm-anna", "Anna");
    const opened = await as("Anna", "dm-anna", "new tab Ski");
    const code = texts(opened)[0].match(/code is ([A-Z]+-\d{4})/)![1];
    const tab = (await store.getTabByCode(code))!;
    for (const [who, chat] of [["Ben", "dm-ben"], ["Cleo", "dm-cleo"]]) {
      await as(who, chat, `JOIN ${code} ${tab.secret.slice(0, 6)}`);
      await as(who, chat, who);
    }
    await as("Anna", "dm-anna", "my revolut is @anna");
    await as("Anna", "dm-anna", "paid 300 for the cabin");
    const ben = texts(await as("Ben", "dm-ben", "who owes what?")).join("\n");
    expect(ben).toMatch(/You → Anna: 100 zł\nrevolut\.me\/anna/);
    expect(ben).not.toMatch(/Cleo → Anna: 100 zł\nrevolut/);
    expect(ben).toMatch(/Cleo → Anna: 100 zł/);
  });
});

describe("real-world message from a tester", () => {
  it("books a partial payback in the same message and answers the settle question", async () => {
    const d = deps(
      scripted({
        "I bought lunch for chris and leslie and paid 64.2, leslie gave me 20, chris gave me 0. how should we calculate now?": {
          kind: "expense", payer: "me", amount: 64.2, currency: "USD", description: "lunch", among: ["me", "Chris", "Leslie"], except: [], confidence: 0.95,
          already_paid: [{ from: "Leslie", amount: 20 }], then_plan: true,
        },
        "I'm Sam": { kind: "set_name", name: "Sam" },
      }),
    );
    await handle(msg({ who: "Sam", text: "I'm Sam" }), d);
    const out = await handle(msg({ who: "Sam", text: "I bought lunch for chris and leslie and paid 64.2, leslie gave me 20, chris gave me 0. how should we calculate now?" }), d);
    const all = texts(out).join("\n");
    expect(all).toMatch(/Leslie already paid back \$20\./);
    // 6420 split 3 = 2140 each; Leslie paid 2000 of her 2140, Chris owes all 2140.
    expect(all).toMatch(/Chris → Sam: \$21\.40/);
    expect(all).toMatch(/Leslie → Sam: \$1\.40/);
    expect(all).toMatch(/2 transfers settle everyone/);
  });

  it("never leaves a browser-demo visitor in silence", async () => {
    const d = deps(scripted({ test: { kind: "chat", addressed: false } }));
    const out = await handle({ ...msg({ who: "Ava", text: "test", chatId: "web:abc123" }), channel: "web" }, d);
    expect(texts(out).join("\n")).toMatch(/only do money/);
  });
});

describe("follow-ups correct the last expense instead of adding one", () => {
  it("treats a repeat of the same amount as a clarification (the live bug from Dec 17)", async () => {
    const d = deps(
      scripted({
        "I bought lunch for T and L, spent 62.1": { kind: "expense", payer: "me", amount: 62.1, currency: "USD", description: "lunch", among: ["me", "T", "L"], except: [], confidence: 0.9 },
        // what the model actually produced for the follow-up
        "Lunch is for 3 of us": { kind: "expense", payer: "L", amount: 62.1, currency: "USD", description: "lunch", among: "all", except: [], confidence: 0.8 },
      }),
    );
    await handle(msg({ who: "Ava", chatId: "dm-ava", isGroup: false, text: "I bought lunch for T and L, spent 62.1" }), d);
    const out = await handle(msg({ who: "Ava", chatId: "dm-ava", isGroup: false, text: "Lunch is for 3 of us" }), d);
    const tabId = (await store.getChat("dm-ava"))!.activeTabId!;
    expect(await store.listExpenses(tabId)).toHaveLength(1);
    expect(texts(out)[0]).toMatch(/That's how I have it: \$62\.10, split 3 ways/);
  });

  it("applies an explicit amend to the sender's last expense", async () => {
    const d = deps(
      scripted({
        "I'm Ava": { kind: "set_name", name: "Ava" },
        "paid 90 for dinner": { kind: "expense", payer: "me", amount: 90, currency: "USD", description: "dinner", among: ["me", "Noah", "Maya"], except: [], confidence: 0.9 },
        "actually it was 120 and Maya wasn't there": { kind: "amend", amount: 120, payer: null, among: null, except: ["Maya"], description: null },
      }),
    );
    await handle(msg({ who: "Ava", text: "I'm Ava" }), d);
    await handle(msg({ who: "Ava", text: "paid 90 for dinner" }), d);
    const out = await handle(msg({ who: "Ava", text: "actually it was 120 and Maya wasn't there" }), d);
    expect(texts(out)[0]).toMatch(/Changed it: Ava paid \$120 for dinner, split between you and Noah\. Ava is owed/);
    const tabId = (await store.getChat("group-1"))!.activeTabId!;
    const exps = await store.listExpenses(tabId);
    expect(exps).toHaveLength(1);
    expect(exps[0].amountMinor).toBe(12000);
  });
});

describe("small talk that is really about the tab", () => {
  it("answers 'what's next' with what is still owed", async () => {
    const { quickIntent } = await import("@/bot/nlu");
    for (const t of ["What's next", "whats left?", "what now", "anything left?"]) expect(quickIntent(t)).toEqual({ kind: "plan" });
  });
});
