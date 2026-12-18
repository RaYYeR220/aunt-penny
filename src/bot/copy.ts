import { formatMoney, type Currency } from "@/lib/money";

/** Everything Penny says lives here, so her voice stays one voice. */
export const copy = {
  introDirect: () =>
    "Hello, love. I'm Aunt Penny. I keep the tab when a group shares costs, so nobody ends up quietly out of pocket.\nWhat should I call you?",
  introGroup: () =>
    "Hello, all. I'm Aunt Penny, and I'll keep this group's tab.\nTell me who paid for what (\"I paid 120 for the tree\"), send me a receipt photo, or ask \"who owes what?\". Say \"I'm Ava\" so I know who's who.",
  niceToMeet: (name: string) => `Lovely to meet you, ${name}.`,
  startHint: () =>
    "Start a tab for your plan: \"new tab Christmas Eve\". Or add my number to your group chat and I'll keep it there.\nThen just tell me who paid: \"I paid 312 for the turkey and wine\".",
  help: () =>
    [
      "Here's what I do:",
      "• \"I paid 120 for the tree\" (add \"for me and Ava\" or \"except Maya\" to narrow it)",
      "• a receipt photo: everyone taps what they had",
      "• \"who owes what?\": the fewest transfers that settle everyone",
      "• \"I paid Ava back\": I tick it off",
      "• \"my venmo is @ava\": passed privately to whoever owes you",
      "• \"undo\": takes back the last one",
    ].join("\n"),
  whoAreYou: () => "Who's this, by the way? Tell me your name (\"I'm Ava\") and I'll fix the label.",
  expenseLogged: (o: { payer: string; amount: string; what: string; count: number; except: string[]; converted?: string }) => {
    const split = o.count === 1 ? "all on them" : `split ${o.count} ways`;
    const except = o.except.length ? ` (not ${o.except.join(", ")})` : "";
    const fx = o.converted ? `, ${o.converted} on the tab` : "";
    return `Noted: ${o.payer} paid ${o.amount}${o.what ? ` for ${o.what}` : ""}, ${split}${except}${fx}.`;
  },
  alreadyPaid: (who: string, amount: string) => `${who} already paid back ${amount}.`,
  position: (name: string, minor: number, c: Currency) =>
    name === "You"
      ? minor > 0
        ? `You're owed ${formatMoney(minor, c)} overall.`
        : minor < 0
          ? `You owe ${formatMoney(-minor, c)} overall.`
          : "You're square."
      : minor > 0
        ? `${name} is owed ${formatMoney(minor, c)} overall.`
        : minor < 0
          ? `${name} owes ${formatMoney(-minor, c)} overall.`
          : `${name} is square.`,
  planHeader: (o: { people: number; expenses: number; total: string; transfers: number; naive: number }) => {
    const saved = o.naive > o.transfers ? ` Paying back one by one would take ${o.naive}.` : "";
    return `The tab: ${o.expenses} expense${o.expenses === 1 ? "" : "s"}, ${o.total}, ${o.people} people.\n${o.transfers} transfer${o.transfers === 1 ? "" : "s"} settle${o.transfers === 1 ? "s" : ""} everyone.${saved}`;
  },
  planLine: (from: string, to: string, amount: string, pay?: string) => `${from} → ${to}: ${amount}${pay ? `\n${pay}` : ""}`,
  square: () => "Everyone's square. Not a cent out of place.",
  emptyTab: () => "Nothing on the tab yet. Tell me who paid for what.",
  paidLogged: (from: string, to: string, amount: string, left: number) =>
    `Ticked off: ${from} → ${to}, ${amount}.${left > 0 ? ` ${left} to go.` : ""}`,
  allSquare: () => "That's everyone square. Merry Christmas, my dears.",
  paidHowMuch: (to: string) => `How much did you send ${to}? Say "I paid ${to} 50".`,
  payHandleSaved: (summary: string) => `Got it. I'll pass ${summary} privately to whoever owes you.`,
  payPrivately: (to: string, amount: string, link: string) => `You owe ${to} ${amount}. Here's how ${to} likes to be paid:\n${link}`,
  payLinkSent: () => "(pay details sent to you privately)",
  payLinkAsk: (to: string) => `(text me directly for ${to}'s pay details)`,
  reclaimed: (name: string) => `${name} is texting from their own phone now, so the tab page no longer speaks for ${name}.`,
  newTab: (name: string, code: string) => `Opened "${name}". Its code is ${code}.\nForward the link below to everyone on the plan: iPhones text me, everyone else can use the page.`,
  joined: (name: string, tab: string) => `You're on "${tab}", ${name}.`,
  joinedAsk: (tab: string) => `You're on "${tab}". What should I call you?`,
  someoneJoined: (name: string, tab: string) => `${name} joined "${tab}".`,
  noSuchTab: (code: string) => `I can't open ${code} from that. Tap the invite link whoever sent it to you, it fills in the whole code.`,
  added: (names: string[]) => `Added ${names.join(", ")} to the tab.`,
  undone: (what: string) => `Taken back: ${what}.`,
  nothingToUndo: () => "There's nothing of yours to take back.",
  nothingToAmend: () => "There's nothing of yours to change yet. Tell me what you paid first.",
  alreadyThat: (amount: string, n: number) => `That's how I have it: ${amount}, split ${n} ways.`,
  amended: (o: { payer: string; amount: string; what: string; names: string[] }) =>
    `Changed it: ${o.payer} paid ${o.amount}${o.what ? ` for ${o.what}` : ""}, split between ${o.names.length > 1 ? `${o.names.slice(0, -1).join(", ")} and ${o.names.at(-1)}` : o.names[0]}.`,
  listHeader: (n: number) => `Last ${n} on the tab:`,
  fallback: () => "I only do money, dear. Try \"I paid 40 for pizza\" or \"who owes what?\".",
  trouble: () => "My glasses slipped. Say that once more?",
  sharedUpdate: (o: { who: string; amount: string; what: string; share: string; tab: string }) =>
    `${o.who} added ${o.amount}${o.what ? ` for ${o.what}` : ""} on "${o.tab}". Your share: ${o.share}.`,
  receiptOpen: (o: { merchant: string | null; items: number; total: string }) =>
    `Receipt${o.merchant ? ` from ${o.merchant}` : ""}: ${o.items} items, ${o.total}.\nTap everything you had. Shared things: tap them too. Say "done" when everyone's in.`,
  receiptMismatch: (items: string, total: string) =>
    `The items add up to ${items} but the receipt says ${total}. I'll spread the difference (tax, tip, service) across everyone's share.`,
  receiptUnreadable: () => "I couldn't read that receipt. A straighter, closer photo usually does it, or just tell me the total.",
  receiptClosed: (lines: string[]) => ["Receipt settled into the tab:", ...lines].join("\n"),
  noOpenReceipt: () => "There's no receipt waiting for claims.",
};
