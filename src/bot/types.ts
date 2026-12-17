import type { Llm } from "./llm";
import type { Store } from "@/store/types";
import type { Currency } from "@/lib/money";
import type { Intent, NluContext } from "./nlu";

export type Sender = {
  hash: string;
  /** Raw handle, only used server-side to @mention the person in a group. */
  handle?: string | null;
  /** Country calling code from the handle, used to guess a first currency (e.g. "48"). */
  country?: string | null;
};

export type InboundMessage = {
  type: "message";
  eventId: string;
  channel: "linq" | "web";
  chatId: string;
  isGroup: boolean;
  sender: Sender;
  messageId?: string;
  text: string;
  images: string[];
  /** Web tab page only: the member the visitor picked ("I'm Marta"). The page link's secret is the access check. */
  actAs?: string;
};

export type InboundVote = {
  type: "poll_vote";
  eventId: string;
  channel: "linq" | "web";
  chatId: string;
  isGroup: boolean;
  sender: Sender;
  pollMessageId: string;
  optionId: string;
  added: boolean;
};

export type Inbound = InboundMessage | InboundVote;

export type Ref = { kind: string; data: Record<string, unknown> };

export type OutboundAction =
  | { kind: "text"; text: string; effect?: { type: "screen" | "bubble"; name: string }; replyTo?: string; mention?: { handle: string; start: number; length: number }; ref?: Ref }
  | { kind: "react"; messageId: string; reaction: "love" | "like" | "laugh" | "emphasize" | "question" }
  | { kind: "sticker"; messageId: string; emoji: string }
  | { kind: "poll"; options: string[]; ref?: Ref }
  | { kind: "link"; url: string }
  | { kind: "image"; url: string }
  | { kind: "notify"; chatId: string; text: string };

export type ReceiptReading = { merchant: string | null; currency: Currency | null; items: { name: string; minor: number }[]; totalMinor: number };

export type Deps = {
  store: Store;
  llm: Llm;
  /** Overrides intent parsing (tests). Defaults to the Nebius parser. */
  parse?: (text: string, ctx: NluContext) => Promise<Intent>;
  /** Reads a receipt photo. */
  readReceipt?: (imageUrl: string) => Promise<ReceiptReading>;
  /** FX: 1 `from` = rate `to`. */
  fx: (from: Currency, to: Currency) => Promise<number>;
  /** Handles currently in a group chat (to seed the tab with everyone, not just whoever spoke first). */
  participants?: (chatId: string) => Promise<{ hash: string; handle: string }[]>;
  baseUrl: string;
  /** Penny's own number, as shown in sms: links. */
  phoneNumber: string | null;
};
