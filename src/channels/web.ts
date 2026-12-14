import { randomUUID } from "node:crypto";
import type { OutboundAction } from "@/bot/types";
import type { Store } from "@/store/types";
import { personHash, redact } from "./verify";

/** What the browser renders: Penny's actions with the message ids the web "phone" assigned to them. */
export type WebAction =
  | { kind: "text"; id: string; text: string; effect?: string; mention?: string }
  | { kind: "react"; messageId: string; reaction: string }
  | { kind: "sticker"; messageId: string; emoji: string }
  | { kind: "poll"; id: string; options: { id: string; text: string }[] }
  | { kind: "link"; id: string; url: string }
  | { kind: "image"; id: string; url: string }
  | { kind: "notify"; chatId: string; text: string };

export const webPersonHash = (session: string, persona: string) => personHash(`web:${session}:${persona.toLowerCase()}`);

/** Executes Penny's actions for the in-browser group chat: same refs as Linq, ids minted locally. */
export async function executeWeb(chatId: string, actions: OutboundAction[], store: Store): Promise<WebAction[]> {
  const out: WebAction[] = [];
  for (const a of actions) {
    switch (a.kind) {
      case "text": {
        const id = `w_${randomUUID()}`;
        if (a.ref) await store.saveMessageRef(id, chatId, a.ref.kind, a.ref.data);
        out.push({ kind: "text", id, text: a.text, effect: a.effect?.name, mention: a.mention ? a.text.slice(a.mention.start, a.mention.start + a.mention.length) : undefined });
        await store.logTurn({ channel: "web", chatRef: chatId.slice(0, 12), direction: "out", text: redact(a.text) });
        break;
      }
      case "poll": {
        const id = `w_${randomUUID()}`;
        const options = a.options.map((text, i) => ({ id: `${id}_o${i}`, text }));
        if (a.ref) {
          const first = Number(a.ref.data.firstItem ?? 0);
          const map: Record<string, number> = {};
          options.forEach((o, i) => (map[o.id] = first + i));
          await store.saveMessageRef(id, chatId, a.ref.kind, { ...a.ref.data, options: map });
        }
        out.push({ kind: "poll", id, options });
        break;
      }
      case "link":
        out.push({ kind: "link", id: `w_${randomUUID()}`, url: a.url });
        break;
      case "image":
        out.push({ kind: "image", id: `w_${randomUUID()}`, url: a.url });
        break;
      case "react":
        out.push({ kind: "react", messageId: a.messageId, reaction: a.reaction });
        break;
      case "sticker":
        out.push({ kind: "sticker", messageId: a.messageId, emoji: a.emoji });
        break;
      case "notify":
        out.push({ kind: "notify", chatId: a.chatId, text: a.text });
        break;
    }
  }
  return out;
}
