import LinqAPIV3 from "@linqapp/sdk";
import type { Inbound, OutboundAction } from "@/bot/types";
import type { Store } from "@/store/types";
import { countryCode, personHash, redact } from "./verify";

let client: LinqAPIV3 | null = null;
export function linq(): LinqAPIV3 {
  client ??= new LinqAPIV3({ apiKey: process.env.LINQ_API_TOKEN, maxRetries: 1, timeout: 8000 });
  return client;
}

export const linqConfigured = () => !!process.env.LINQ_API_TOKEN && !!process.env.LINQ_WEBHOOK_SECRET;

type Handle = { handle: string; is_me?: boolean | null };
type Part = { type: string; value?: string; url?: string; mime_type?: string };

/** Turns a verified Linq webhook payload into Penny's channel-agnostic inbound event (or null to ignore). */
export function toInbound(payload: { event_id: string; event_type: string; data: Record<string, unknown> }): Inbound | null {
  const d = payload.data as {
    id?: string;
    direction?: "inbound" | "outbound";
    chat?: { id: string; is_group?: boolean | null };
    sender_handle?: Handle;
    parts?: Part[];
    message_id?: string;
    option_id?: string;
  };
  if (!d.chat?.id || !d.sender_handle?.handle) return null;
  if (d.direction === "outbound" || d.sender_handle.is_me) return null; // our own echo
  const sender = { hash: personHash(d.sender_handle.handle), handle: d.sender_handle.handle, country: countryCode(d.sender_handle.handle) };
  const base = { eventId: payload.event_id, channel: "linq" as const, chatId: d.chat.id, isGroup: !!d.chat.is_group, sender };

  if (payload.event_type === "message.received") {
    const parts = d.parts ?? [];
    const text = parts
      .filter((p) => p.type === "text" && p.value)
      .map((p) => p.value!)
      .join("\n");
    const images = parts.filter((p) => p.type === "media" && p.url && (p.mime_type ?? "").startsWith("image/")).map((p) => p.url!);
    return { ...base, type: "message", messageId: d.id, text, images };
  }
  if ((payload.event_type === "poll.vote.added" || payload.event_type === "poll.vote.removed") && d.message_id && d.option_id) {
    return { ...base, type: "poll_vote", pollMessageId: d.message_id, optionId: d.option_id, added: payload.event_type === "poll.vote.added" };
  }
  return null;
}

/** Group participants (except Penny), hashed, so a new group tab starts with everyone in it. */
export async function linqParticipants(chatId: string) {
  const chat = await linq().chats.retrieve(chatId);
  return chat.handles
    .filter((h) => !h.is_me && (h.status ?? "active") === "active")
    .map((h) => ({ hash: personHash(h.handle), handle: h.handle }));
}

export async function startTyping(chatId: string) {
  await linq().chats.typing.start(chatId).catch(() => undefined);
}

/** Executes Penny's actions against Linq, in order, remembering message ids that later events refer to. */
export async function executeLinq(chatId: string, actions: OutboundAction[], store: Store, idempotencyPrefix: string) {
  const api = linq();
  let i = 0;
  for (const a of actions) {
    const key = `${idempotencyPrefix}:${i++}`;
    try {
      switch (a.kind) {
        case "text": {
          const part: Record<string, unknown> = { type: "text", value: a.text };
          if (a.mention) {
            part.mention = a.mention.handle;
            part.mention_range = [a.mention.start, a.mention.start + a.mention.length];
          }
          const res = await api.chats.messages.send(chatId, {
            message: {
              parts: [part as never],
              ...(a.effect ? { effect: a.effect } : {}),
              ...(a.replyTo ? { reply_to: { message_id: a.replyTo } } : {}),
              idempotency_key: key,
            },
          });
          if (a.ref) await store.saveMessageRef(res.message.id, chatId, a.ref.kind, a.ref.data);
          await store.logTurn({ channel: "linq", chatRef: chatId.slice(0, 8), direction: "out", text: redact(a.text) });
          break;
        }
        case "react":
          await api.messages.addReaction(a.messageId, { operation: "add", type: a.reaction });
          break;
        case "sticker":
          await api.messages.addReaction(a.messageId, { operation: "add", type: "sticker", emoji: a.emoji });
          break;
        case "poll": {
          const env = await api.chats.polls.create(chatId, { poll: { options: a.options.map((text) => ({ text: text.slice(0, 120) })), idempotency_key: key } });
          if (a.ref) {
            const first = Number(a.ref.data.firstItem ?? 0);
            const options: Record<string, number> = {};
            env.poll.options.forEach((o, idx) => (options[o.option_id] = first + idx));
            await store.saveMessageRef(env.message_id, chatId, a.ref.kind, { ...a.ref.data, options });
          }
          break;
        }
        case "link":
          await api.chats.messages.send(chatId, { message: { parts: [{ type: "link", value: a.url }], idempotency_key: key } });
          break;
        case "image":
          await api.chats.messages.send(chatId, { message: { parts: [{ type: "media", url: a.url }], idempotency_key: key } });
          break;
        case "notify":
          await api.chats.messages.send(a.chatId, { message: { parts: [{ type: "text", value: a.text }], idempotency_key: key } });
          await store.logTurn({ channel: "linq", chatRef: a.chatId.slice(0, 8), direction: "out", text: redact(a.text) });
          break;
      }
    } catch (err) {
      // One failed action (e.g. a sticker on an SMS thread) must not swallow the rest of the reply.
      console.error("linq action failed", a.kind, err instanceof Error ? err.message : err);
    }
  }
}
