import { randomUUID } from "node:crypto";
import { z } from "zod";
import { handle } from "@/bot/handle";
import { runtimeDeps } from "@/bot/runtime";
import { copy } from "@/bot/copy";
import { executeWeb, webPersonHash, type WebAction } from "@/channels/web";
import { redact } from "@/channels/verify";
import { CURRENCIES } from "@/lib/money";

export const maxDuration = 60;

const Body = z.object({
  session: z.string().regex(/^[a-zA-Z0-9_-]{6,64}$/),
  persona: z.string().min(1).max(24),
  currency: z.enum(CURRENCIES).default("USD"),
  messageId: z.string().max(80).optional(),
  text: z.string().max(500).optional(),
  image: z.enum(["chicago", "brooklyn"]).optional(), // the browser demo may only send the bundled sample receipts
  vote: z.object({ pollMessageId: z.string().max(80), optionId: z.string().max(100), added: z.boolean() }).optional(),
  people: z.array(z.string().min(1).max(24)).max(8).optional(),
});

/**
 * The web brain: the same Penny that answers on iMessage, driven from a browser group chat.
 * POST {session, persona, text | image | vote}. Returns Penny's actions plus the model telemetry.
 */
export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "bad request" }, { status: 400 });
  const b = parsed.data;
  const deps = runtimeDeps();
  const { store } = deps;
  const chatId = `web:${b.session}`;
  const started = Date.now();

  // First visit: the browser group gets its own demo tab with everyone already in it.
  const intro: WebAction[] = [];
  let chat = await store.getChat(chatId);
  if (!chat) {
    chat = await store.upsertChat({ id: chatId, channel: "web", isGroup: true, activeTabId: null });
    const tab = await store.createTab({ name: "Browser group", baseCurrency: b.currency, kind: "demo" });
    await store.setChatTab(chatId, tab.id);
    for (const name of b.people ?? [b.persona]) {
      const hash = webPersonHash(b.session, name);
      await store.upsertPerson({ hash, channel: "web" });
      await store.setPersonName(hash, name);
      await store.ensureMember(tab.id, name, "web", hash);
    }
    intro.push({ kind: "text", id: `w_${randomUUID()}`, text: copy.introGroup() });
  }
  const hash = webPersonHash(b.session, b.persona);
  const person = await store.upsertPerson({ hash, channel: "web" });
  if (!person.displayName) {
    await store.setPersonName(hash, b.persona);
    if (chat.activeTabId) await store.ensureMember(chat.activeTabId, b.persona, "web", hash);
  }

  const sender = { hash, handle: null, country: null };
  const eventId = `web_${randomUUID()}`;
  const inbound = b.vote
    ? ({ type: "poll_vote", eventId, channel: "web", chatId, isGroup: true, sender, ...b.vote } as const)
    : ({ type: "message", eventId, channel: "web", chatId, isGroup: true, sender, messageId: b.messageId, text: b.text ?? "", images: b.image ? [`${deps.baseUrl}/receipts/${b.image}.jpg`] : [] } as const);

  if (inbound.type === "message") await store.logTurn({ channel: "web", chatRef: chatId.slice(0, 12), direction: "in", text: redact(inbound.text || "[photo]") });
  let actions: WebAction[];
  try {
    actions = [...intro, ...(await executeWeb(chatId, await handle(inbound, deps), store))];
  } catch (err) {
    console.error("brain failed", err instanceof Error ? err.stack : err);
    actions = [...intro, { kind: "text", id: `w_${randomUUID()}`, text: copy.trouble() }];
  }
  const llm = await store.lastLlmCall();
  const tab = chat.activeTabId ? await store.getTab(chat.activeTabId) : null;
  return Response.json({
    ok: true,
    actions,
    elapsedMs: Date.now() - started,
    model: llm ? { model: llm.model, latencyMs: llm.latencyMs, tokensPerSec: llm.tokensPerSec } : null,
    tab: tab ? { code: tab.code, secret: tab.secret } : null,
  });
}
