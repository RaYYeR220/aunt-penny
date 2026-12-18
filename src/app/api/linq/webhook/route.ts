import { after } from "next/server";
import { handle } from "@/bot/handle";
import { runtimeDeps } from "@/bot/runtime";
import { copy } from "@/bot/copy";
import { executeLinq, startTyping, toInbound } from "@/channels/linq";
import { redact, verifyStandardWebhook } from "@/channels/verify";
import { countLinqUser } from "@/channels/telemetry";

export const maxDuration = 60;

export async function POST(request: Request) {
  const raw = await request.text();
  if (!verifyStandardWebhook(raw, request.headers, process.env.LINQ_WEBHOOK_SECRET ?? "")) {
    return Response.json({ ok: false, error: "bad signature" }, { status: 401 });
  }
  let payload: { event_id: string; event_type: string; data: Record<string, unknown> };
  try {
    payload = JSON.parse(raw);
  } catch {
    return Response.json({ ok: false, error: "bad json" }, { status: 400 });
  }
  const inbound = toInbound(payload);
  if (!inbound) return Response.json({ ok: true, ignored: payload.event_type });

  // Linq waits 10 s at most: acknowledge now, do the work after the response.
  after(async () => {
    const deps = runtimeDeps();
    if (inbound.type === "message") {
      await Promise.all([startTyping(inbound.chatId), countLinqUser(inbound.sender.handle)]);
      await deps.store.logTurn({ channel: "linq", chatRef: inbound.chatId.slice(0, 8), direction: "in", text: redact(inbound.text || "[photo]") }).catch(() => undefined);
    }
    try {
      const actions = await handle(inbound, deps);
      await executeLinq(inbound.chatId, actions, deps.store, inbound.eventId);
    } catch (err) {
      console.error("penny failed", err instanceof Error ? err.stack : err);
      if (inbound.type === "message") await executeLinq(inbound.chatId, [{ kind: "text", text: copy.trouble() }], deps.store, `${inbound.eventId}:err`);
    }
  });
  return Response.json({ ok: true });
}
