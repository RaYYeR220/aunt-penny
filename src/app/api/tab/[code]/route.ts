import { randomUUID } from "node:crypto";
import { z } from "zod";
import { handle } from "@/bot/handle";
import { runtimeDeps } from "@/bot/runtime";
import { copy } from "@/bot/copy";
import { executeWeb } from "@/channels/web";
import { executeLinq, linqConfigured } from "@/channels/linq";
import { personHash, redact } from "@/channels/verify";
import type { OutboundAction } from "@/bot/types";

export const maxDuration = 60;

const Body = z.object({
  k: z.string().min(6).max(40),
  browser: z.string().regex(/^[a-zA-Z0-9_-]{16,64}$/),
  memberId: z.string().uuid().optional(),
  newName: z.string().min(1).max(32).optional(),
  text: z.string().min(1).max(400).optional(),
  claim: z.object({ receiptId: z.string().uuid(), item: z.number().int().min(0).max(60), on: z.boolean() }).optional(),
});

/**
 * The tab page's way in for people without iMessage: pick who you are, then talk to the same Penny.
 * Access is the tab link's secret, the same thing that lets you read the page.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/tab/[code]">) {
  const { code } = await ctx.params;
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "bad request" }, { status: 400 });
  const b = parsed.data;
  const deps = runtimeDeps();
  const { store } = deps;
  const tab = await store.getTabByCode(code);
  if (!tab || tab.secret !== b.k) return Response.json({ ok: false, error: "not found" }, { status: 404 });

  // This browser's identity on this tab. A member belongs to whoever claimed it first: an iMessage
  // number, or one browser. Nobody else can speak as them from the page.
  const hash = personHash(`tabweb:${tab.id}:${b.browser}`);
  await store.upsertPerson({ hash, channel: "web" });

  if (b.newName) {
    const m = await store.ensureMember(tab.id, b.newName, "web", hash);
    if (m.personHash !== hash) return Response.json({ ok: false, error: "That name is taken on this tab." }, { status: 409 });
    return Response.json({ ok: true, memberId: m.id, name: m.name });
  }

  const members = await store.listMembers(tab.id);
  const me = members.find((m) => m.id === b.memberId);
  if (!me) return Response.json({ ok: false, error: "pick who you are" }, { status: 400 });
  if (me.personHash && me.personHash !== hash) {
    return Response.json({ ok: false, error: `${me.name} is already in this tab from another phone or browser.` }, { status: 403 });
  }
  if (!me.personHash) {
    await store.bindMember(me.id, hash);
    me.personHash = hash;
  }

  if (b.claim) {
    const receipt = await store.getReceipt(b.claim.receiptId);
    if (!receipt || receipt.tabId !== tab.id || receipt.status !== "claiming" || !receipt.items[b.claim.item]) {
      return Response.json({ ok: false, error: "receipt closed" }, { status: 409 });
    }
    const items = receipt.items.map((it, i) => {
      if (i !== b.claim!.item) return it;
      const set = new Set(it.claimants);
      if (b.claim!.on) set.add(me.id);
      else set.delete(me.id);
      return { ...it, claimants: [...set] };
    });
    await store.updateReceipt(receipt.id, { items });
    return Response.json({ ok: true });
  }

  if (!b.text) return Response.json({ ok: false, error: "nothing to do" }, { status: 400 });
  const chatId = `tabweb:${tab.id}`;
  await store.upsertChat({ id: chatId, channel: "web", isGroup: false, activeTabId: tab.id });
  await store.setChatTab(chatId, tab.id);
  await store.logTurn({ channel: "web", chatRef: code, direction: "in", text: redact(b.text) });

  let actions: OutboundAction[];
  try {
    actions = await handle(
      { type: "message", eventId: `tabweb_${randomUUID()}`, channel: "web", chatId, isGroup: false, sender: { hash }, text: b.text, images: [], actAs: me.id },
      deps,
    );
  } catch (err) {
    console.error("tab page failed", err instanceof Error ? err.stack : err);
    actions = [{ kind: "text", text: copy.trouble() }];
  }
  // Updates meant for people's iMessage threads go out through Linq; the rest is shown on the page.
  const notifies = actions.filter((a) => a.kind === "notify");
  if (notifies.length && linqConfigured()) await executeLinq("", notifies, store, `tabweb:${randomUUID()}`);
  const shown = await executeWeb(chatId, actions.filter((a) => a.kind !== "notify" && a.kind !== "react" && a.kind !== "sticker"), store);
  return Response.json({ ok: true, replies: shown.filter((a) => a.kind === "text").map((a) => (a.kind === "text" ? a.text : "")) });
}
