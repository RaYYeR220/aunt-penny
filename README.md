# Aunt Penny

**The aunt in your group chat who remembers who paid.**

Add Aunt Penny's number to an iMessage group. Tell her who paid for what, send her the receipt, and ask who owes what. She answers with the fewest transfers that settle everyone, then ticks each one off as it's paid.

- Live: https://aunt-penny.vercel.app
- Try it without an iPhone: https://aunt-penny.vercel.app/try
- Changelog: https://aunt-penny.vercel.app/progress
- Settle-up maths side by side: https://aunt-penny.vercel.app/untangler
- Demo video (55 s): https://youtu.be/HbCZGJZ-LA0
- Text her: +1 (415) 294-5092 on iMessage
- Review in five minutes: [JUDGES.md](JUDGES.md)

## What it does

| You text | Penny does |
|---|---|
| `paid 312 for the turkey and wine, everyone except Maya` | Logs it with a 👍 tapback and splits it to the cent between the right people |
| a receipt photo | Reads every line, posts a native iMessage poll so each person taps what they had, spreads tax, tip or service pro rata |
| `who owes what?` | Replies with the provably smallest set of transfers, one message per transfer, @mentioning who pays |
| `I paid Noah back` | Peels a ✅ sticker onto that line of the plan; the last one sets off confetti |
| `my venmo is @ava` | Passes your pay link privately to whoever owes you |
| `paid €40 for mulled wine` | Converts at the ECB rate of the day into the tab's currency (USD, EUR, GBP, PLN) |
| `new tab Christmas Eve` | Opens a shared tab and returns an invite link for people outside the group chat |

Friends without iMessage join the same tab from its web page: pick your name, tell Penny what you paid, tick your receipt items, mark your transfers sent. The group chat hears about it.

## Fewest transfers, worked out properly

Most split apps pair the biggest debtor with the biggest creditor until everyone is square. That greedy pass is quick but not minimal. Penny looks for the largest number of groups of people whose balances cancel among themselves: with *k* people carrying a balance and *g* such groups, the minimum is exactly *k − g* transfers. She finds *g* with a dynamic program over subsets (exact up to 16 people with a balance, greedy above that), then settles inside each group.

The property tests check the result against an independent backtracking solver on random balances, and check that every plan zeroes every balance and never emits a zero transfer.

To see the difference, open [Penny's Untangler](https://aunt-penny.vercel.app/untangler) and load the ski cabin example: seven friends, six costs, 31 paybacks one by one, 6 with biggest-first, 4 at the minimum. The Untangler was built in Shelled; its source is in [`untangler/`](untangler/).

## Does it understand people?

On 40 hand-labelled holiday messages (English, plus a few in Polish), Penny reads 39 correctly (97.5%); on a fresh held-out set of 12 that was never used to tune the prompt, all 12. A keyword parser that grabs the first number and assumes the sender paid scores 32.5% and 16.7%. Cases, grader and results are in `eval/`; every claim is listed with its evidence in [CLAIMS.md](CLAIMS.md).

## How it works

```
iMessage ──► Linq ──webhook──► /api/linq/webhook ──► verify signature, dedupe event id, 200 at once
                                        │
                                        └─ after(): bot core ──► OutboundAction[] ──► Linq API
                                              │      │                (text, tapback, sticker,
                         intent + receipt ────┘      └── ledger engine   poll, link, effect)
                         reading: open models            (integer minor units, splits,
                         on Nebius Token Factory          FX, minimum transfers)
                                                     │
browser ──► /api/brain (same core, simulated group) ─┤
tab page ─► /api/tab/[code] (same core, as a member) ┘──► Neon Postgres
```

- **The model only reads.** Every message is turned into a JSON intent by `Qwen/Qwen3-30B-A3B-Instruct-2507` (fallback `zai-org/GLM-5.3-Flash`) and validated with zod; receipts are read by `Qwen/Qwen3.8-27B`. All arithmetic is plain TypeScript on integer minor units. An invalid or ambiguous reading never writes to the ledger.
- **Linq's 10 s webhook budget.** The route verifies the Standard Webhooks signature (300 s replay window), records the event id, returns 200, and does the work in `after()`. Duplicate deliveries are dropped.
- **Group manners.** In a group, Penny answers when spoken to or when a message is clearly a shared cost; chatter gets silence.
- **Privacy.** People are keyed by an HMAC of their handle. Raw handles stay server-side and are only used to @mention someone in their own group. `/api/turns` shows the last five turns with phones, emails, IBANs, @handles and pay links redacted.

## Run it

```bash
npm install
cp .env.example .env.local   # fill in the values below
npx drizzle-kit push         # create the tables
npm run dev
npm test
```

| Variable | What it is |
|---|---|
| `DATABASE_URL` | Neon Postgres connection string |
| `NEBIUS_API_KEY` | Nebius Token Factory key |
| `NEBIUS_TEXT_MODEL` / `NEBIUS_FALLBACK_MODEL` / `NEBIUS_VISION_MODEL` | Model ids (defaults above) |
| `LINQ_API_TOKEN` | Linq API token |
| `LINQ_WEBHOOK_SECRET` | `whsec_…` secret of the webhook subscription |
| `LINQ_PHONE_NUMBER` | Penny's number in E.164, used for `sms:` links |
| `PERSON_HASH_SECRET` | Key for hashing handles |
| `PUBLIC_BASE_URL` | Optional, the public origin for invite links |
| `MS_INGEST_KEY` / `MS_PROJECT_ID` | Optional. Counts each iMessage sender once on the Merry Shipmas users board. The id is an HMAC keyed by `PERSON_HASH_SECRET`, which never leaves the server; unset means nothing is sent |

## Endpoints

- `GET /api/health`: service, version, Linq and database status, model ids, counters
- `GET /api/turns`: the last five turns, redacted
- `POST /api/brain`: the same Penny from a browser group chat (`{session, persona, text | image | vote}`)
- `POST /api/linq/webhook`: Linq events (`message.received`, `poll.vote.added`, `poll.vote.removed`)

## Honest limits

- Penny never moves money. She hands out pay links; people pay each other the way they always do.
- Native polls, stickers, tapbacks and effects are iMessage features. SMS and RCS members get plain text and can use the tab page.
- The number is a Linq sandbox line: someone has to text it first before it can reply.
- Above 16 people with a non-zero balance the plan falls back to greedy matching (still correct, maybe not minimal).
- One message with two payers ("Maya and I paid 50 each") is booked as one payment; send two messages.

## License

MIT
