/** Every shipped version, newest first. Feedback entries quote the note that caused the change. */
export type Version = {
  version: string;
  date: string; // YYYY-MM-DD
  title: string;
  shipped: string[];
  feedback?: { from: string; note: string; change: string }[];
};

export const VERSIONS: Version[] = [
  {
    version: "1.8.0",
    date: "2026-12-20",
    title: "Say what's real",
    shipped: [
      "The receipt poll in the browser demo is labelled \"iMessage poll\": on iPhone, Penny sends a native Messages poll through Linq and hears each tap as a vote",
    ],
    feedback: [
      {
        from: "talos-ii, Merry Shipmas tester, Dec 20",
        note: "In the browser demo, I noticed a UI element within a message that shouldn't exist in iMessage.",
        change: "It does exist: the item list is a real iMessage poll, created through Linq's polls API, and every tap arrives as a vote webhook. The browser demo never said so. Now the poll carries an \"iMessage poll\" label and a note on how it works on iPhone.",
      },
    ],
  },
  {
    version: "1.7.0",
    date: "2026-12-18",
    title: "See the maths",
    shipped: [
      "Penny's Untangler at /untangler: add people and costs, compare three ways to settle (one by one, biggest first, fewest possible) side by side, see who pays whom, tick payments off. Built in Shelled",
      "Ski cabin example: seven friends, six costs. 31 paybacks one by one, 6 with the usual biggest-first shortcut, 4 at the true minimum. The same numbers come out of Penny's own engine (a test pins them)",
      "People who text Penny are counted on the Merry Shipmas users board as a one-way hash, never the number",
    ],
  },
  {
    version: "1.6.0",
    date: "2026-12-18",
    title: "Never a dead end",
    shipped: [
      "The browser demo no longer depends on browser storage, so it works inside embedded and privacy-locked windows",
      "If anything breaks, you get a way back (try again, or open the demo) instead of an error page; a missing page points to the demo too",
      "\"What's next?\" and \"what's left?\" answer with the transfers still to make",
      "In your own thread Penny talks to you: \"You → Noah: $20\", \"You're owed $30 overall\"",
    ],
    feedback: [
      {
        from: "@daiwik, Merry Shipmas tester, Dec 17",
        note: "I tried in browser, and I simply kept seeing an error page instead, and could not actually see how your project worked.",
        change: "The demo ran inside the reviewers' embedded window during a redeploy and could fall over. It now runs without storage, and any failure shows a recovery page with the demo one tap away.",
      },
      {
        from: "@akamarkman, Merry Shipmas tester, Dec 17",
        note: "When I use the web chat box, after sending the first message, the window said page can't find, so the web version is not working.",
        change: "Re-tested the chat inside the same sandboxed, credentialless frame the review panel uses: first message, reply and tab link all load. Not-found now has its own page that leads back into the chat.",
      },
      {
        from: "A real iMessage conversation, Dec 17",
        note: "What's next",
        change: "Penny answered \"I only do money\". Now \"what's next?\" gets the remaining transfers.",
      },
    ],
  },
  {
    version: "1.5.0",
    date: "2026-12-17",
    title: "Corrections, not duplicates",
    shipped: [
      "\"Lunch is for 3 of us\", \"actually it was 70\", \"Maya wasn't there\": Penny changes your last expense instead of adding a second one",
      "The same amount from the same person within 15 minutes is read as a clarification, never a double charge",
      "Paybacks mentioned with an expense are caught even with a typo in the name",
    ],
    feedback: [
      {
        from: "The first real iMessage conversation, Dec 17",
        note: "I bought lunch for T and L, spent 62.1, we should split … Lunch is for 3 of us",
        change: "The follow-up was booked as a second $62.10 lunch paid by L. Now follow-ups amend the last entry, and a repeat of the same amount is treated as a clarification.",
      },
    ],
  },
  {
    version: "1.4.0",
    date: "2026-12-17",
    title: "One message can say it all",
    shipped: [
      "\"I paid 64.20 for lunch for Chris and Leslie, Leslie gave me 20\": the lunch is split and Leslie's 20 is booked as paid back in one go",
      "End the same message with \"how should we settle?\" and the plan comes straight after",
      "In the browser demo Penny always answers, even when the message isn't about money",
      "Amounts are taken exactly as written, never silently converted",
    ],
    feedback: [
      {
        from: "A visitor in the browser demo, Dec 17",
        note: "I bought lunch for chris and leslie and paid 64.2, leslie gave me 20, chris gave me 0. We should split. how should we calculate now?",
        change: "Penny logged the lunch but ignored Leslie's 20 and the question. Now she books the 20 as a payback and answers with the plan; \"test\" no longer gets silence.",
      },
    ],
  },
  {
    version: "1.3.0",
    date: "2026-12-17",
    title: "Her own number, and a new look",
    shipped: [
      "Penny has a real iMessage number: text +1 (415) 294-5092 or add it to your group chat",
      "The site now shows a real group thread replaying the whole evening: an expense gets a tapback, \"who owes what?\" gets the plan, every payment peels a ✅, the last one sets off confetti",
      "Dollars and an English-speaking cast by default; euros, pounds and złoty still convert at the ECB rate",
      "The browser group chat looks and behaves like the iMessage thread, with a Chicago holiday dinner receipt to split",
      "Pay details stay private: only the person who owes sees them, in their own thread",
    ],
  },
  {
    version: "1.2.0",
    date: "2026-12-17",
    title: "Room at the table for friends without iPhones",
    shipped: [
      "The tab page now takes part: pick your name, tell Penny what you paid, tick your receipt items, mark your transfers sent",
      "Whatever you do on the page shows up in the group's iMessage thread",
      "A name belongs to one phone or one browser; texting from your number takes it back if someone claimed it on the page first",
      "Descriptions lose links before they reach anyone else's thread",
    ],
  },
  {
    version: "1.1.0",
    date: "2026-12-17",
    title: "Send her the receipt",
    shipped: [
      "Photograph the bill: Penny reads every line and posts a native iMessage poll so each person taps what they had",
      "Shared dishes split between whoever tapped them; service, tax and tip spread in proportion",
      "Try it in the browser with a Chicago holiday dinner receipt or a Brooklyn pizza one",
    ],
  },
  {
    version: "1.0.0",
    date: "2026-12-14",
    title: "Penny keeps the tab",
    shipped: [
      "Add Penny's number to an iMessage group, or open a shared tab and invite people with one link",
      "\"I paid 312 for the turkey and wine, everyone except Maya\": logged with a tapback, split exactly to the cent",
      "\"who owes what?\": the provably smallest set of transfers, each line @mentioning who pays",
      "\"I paid Noah back\": the plan line gets a ✅ sticker; the last one sets off confetti",
      "Euro, dollar and pound expenses convert at the ECB rate of the day",
      "A browser version of the same group chat at /try, for anyone without an iPhone",
    ],
  },
];

export const CURRENT_VERSION = VERSIONS[0];
