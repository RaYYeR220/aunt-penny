import { z } from "zod";
import { CURRENCIES, type Currency } from "@/lib/money";
import { extractJson, type Llm } from "./llm";

const currency = z.enum(CURRENCIES).nullable().catch(null);
const names = z.array(z.string().min(1).max(40)).max(30);

const PayHandleSchema = z.object({
  kind: z.enum(["revolut", "paypal", "iban", "blik", "venmo", "cashapp", "other"]),
  value: z.string().min(2).max(64),
});

export const IntentSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("expense"),
    payer: z.string().min(1).max(40),
    amount: z.number().positive().max(1_000_000),
    currency,
    description: z.string().max(80).default(""),
    among: z.union([z.literal("all"), names]).default("all"),
    except: names.default([]),
    confidence: z.number().min(0).max(1).default(0.9),
    /** People who already paid the payer back part of this, in the same message ("Leslie gave me 20"). */
    already_paid: z
      .array(z.object({ from: z.string().min(1).max(40), amount: z.number().positive().max(1_000_000) }))
      .max(10)
      .optional()
      .catch(undefined),
    /** The message also asks who owes what or how to settle. */
    then_plan: z.boolean().optional().catch(undefined),
  }),
  z.object({ kind: z.literal("plan") }),
  z.object({ kind: z.literal("paid"), from: z.string().min(1).max(40), to: z.string().min(1).max(40), amount: z.number().positive().nullable().catch(null) }),
  z.object({ kind: z.literal("set_name"), name: z.string().min(1).max(32) }),
  z.object({ kind: z.literal("pay_handle"), handles: z.array(PayHandleSchema).min(1).max(4) }),
  z.object({ kind: z.literal("new_tab"), name: z.string().min(1).max(40), currency }),
  z.object({ kind: z.literal("add_people"), names: names.min(1) }),
  z.object({ kind: z.literal("undo") }),
  z.object({
    kind: z.literal("amend"),
    amount: z.number().positive().max(1_000_000).nullable().catch(null).default(null),
    payer: z.string().min(1).max(40).nullable().catch(null).default(null),
    among: z.union([z.literal("all"), names]).nullable().catch(null).default(null),
    except: names.catch([]).default([]),
    description: z.string().max(80).nullable().catch(null).default(null),
  }),
  z.object({ kind: z.literal("list") }),
  z.object({ kind: z.literal("claims_done") }),
  z.object({ kind: z.literal("help") }),
  z.object({ kind: z.literal("chat"), addressed: z.boolean().default(false) }),
]);

export type Intent = z.infer<typeof IntentSchema>;

export type NluContext = {
  members: string[];
  sender: string | null; // the sender's name in this tab, if known
  currency: Currency;
  isGroup: boolean;
  recent: string[]; // last few expenses, human readable
  openReceipt: boolean;
};

/** Messages Penny understands without asking a model: fast, free and exact. */
export function quickIntent(text: string): Intent | { kind: "join"; code: string; key: string | null } | { kind: "start" } | null {
  const t = text.trim();
  if (/^(start|hi|hello|hey|hej|cześć|czesc)[!. ]*$/i.test(t)) return { kind: "start" };
  const join = t.match(/^join\s+([a-z]+-\d{4})(?:\s+([A-Za-z0-9_-]{6,16}))?/i);
  if (join) return { kind: "join", code: join[1].toUpperCase(), key: join[2] ?? null };
  if (/^(help|\?|what can you do\??)$/i.test(t)) return { kind: "help" };
  if (/^(penny[,!:]?\s*)?(undo|scratch that|delete (that|the last( one)?))[.!]*$/i.test(t)) return { kind: "undo" };
  if (/^(penny[,!:]?\s*)?(who owes (what|who)|settle( up)?|balances?|the tab|how do we stand|what do i owe|what'?s next|what'?s left|what now|anything left)\??[.!]*$/i.test(t)) return { kind: "plan" };
  if (/^(penny[,!:]?\s*)?(done|that'?s everyone|all claimed|close (the )?receipt)[.!]*$/i.test(t)) return { kind: "claims_done" };
  return null;
}

const SYSTEM = `You read one chat message sent to Aunt Penny, a bot that keeps a shared expense tab for a group, and return ONLY a JSON object describing it.

Intents:
- {"kind":"expense","payer":NAME|"me","amount":NUMBER,"currency":"PLN"|"EUR"|"USD"|"GBP"|null,"description":SHORT,"among":"all"|[NAMES],"except":[NAMES],"confidence":0..1,"already_paid":[{"from":NAME,"amount":NUMBER}],"then_plan":BOOL}
  already_paid: money someone already gave or sent the payer towards THIS expense, in the same message ("Leslie gave me 20" -> [{"from":"Leslie","amount":20}]; "Chris gave me 0" adds nothing). Match misspelled names to the people mentioned ("lelie" = "Leslie"). Never drop a payback the message states. then_plan: true if the same message also asks who owes what or how to settle.
  Someone paid for something the group shares. payer = whoever the message says paid, bought, got, grabbed or covered it; "me" only when the sender says I/me or names nobody. "me"/"I" = the sender. "for me and Kasia" -> among ["me","Kasia"]. "split with Kasia" or "shared with Kasia" -> among ["me","Kasia"] (the sender is always in a split they describe). "everyone except Marta" -> among "all", except ["Marta"]. Quantities multiply: "3 bottles at 45 each" -> amount 135. Money nobody paid (a saving, a discount, a price seen in a shop, a budget) is NOT an expense: use chat. Currency null if not stated (zł/pln->PLN, €/eur->EUR, $->USD, £->GBP). confidence < 0.6 if it might be a private purchase or a joke.
- {"kind":"plan"}  who owes what / settle up / balances.
- {"kind":"paid","from":NAME|"me","to":NAME|"me","amount":NUMBER|null}  someone sent money to settle ("I paid Kasia back", "Tomek sent me 50").
- {"kind":"set_name","name":NAME}  the sender tells their name ("I'm Kasia", "call me Tom").
- {"kind":"pay_handle","handles":[{"kind":"revolut"|"paypal"|"iban"|"blik"|"venmo"|"cashapp"|"other","value":STRING}]}  how the sender wants to be paid.
- {"kind":"new_tab","name":NAME,"currency":...}  start a new shared tab ("new tab ski trip in euros").
- {"kind":"add_people","names":[NAMES]}  add people to the tab without an expense.
- {"kind":"undo"}  remove the last expense.
- {"kind":"amend","amount":NUMBER|null,"payer":NAME|"me"|null,"among":"all"|[NAMES]|null,"except":[NAMES],"description":SHORT|null}  the message corrects or clarifies the most recent expense instead of adding a new one ("lunch is for 3 of us", "actually it was 70", "Maya wasn't there", "that was for me and Leo"). Only fill what changes; null keeps it. If a message repeats a recent expense's amount to say who it was for, it is amend, not a new expense.
- {"kind":"list"}  list expenses.
- {"kind":"claims_done"}  finished claiming receipt items.
- {"kind":"help"}
- {"kind":"chat","addressed":BOOL}  anything else. addressed=true only if the message speaks to Penny/the bot.

Use member names exactly as listed when they match (case-insensitive, nicknames allowed). Never invent amounts: "amount" is exactly the number written in the message, in the currency written, never converted. Numbers like "312,50" mean 312.50.`;

export async function parseIntent(llm: Llm, text: string, ctx: NluContext): Promise<Intent> {
  const context = [
    `Members: ${ctx.members.length ? ctx.members.join(", ") : "(none yet)"}`,
    `Sender: ${ctx.sender ?? "unknown"}`,
    `Tab currency: ${ctx.currency}`,
    `Chat: ${ctx.isGroup ? "group chat" : "direct chat"}`,
    ctx.openReceipt ? "A receipt is open for item claims." : "",
    ctx.recent.length ? `Recent expenses: ${ctx.recent.join("; ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  const { text: reply } = await llm.complete({
    purpose: "intent",
    json: true,
    maxTokens: 220,
    messages: [
      { role: "system", content: SYSTEM },
      { role: "user", content: `${context}\n\nMessage: ${JSON.stringify(text)}` },
    ],
  });
  const parsed = IntentSchema.safeParse(extractJson(reply));
  if (!parsed.success) return { kind: "chat", addressed: /\bpenny\b/i.test(text) };
  return parsed.data;
}
