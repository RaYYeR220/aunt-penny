# Review Aunt Penny in five minutes

Demo video (55 s): https://youtu.be/HbCZGJZ-LA0

## 1. Text her (iPhone, 1 minute)

Text **hi** to **+1 (415) 294-5092**. Tell her your name, then try:

- `paid 60 for pizza with Sam and Jo`
- `Jo gave me 20`
- `who owes what?`
- `I paid Sam back`
- `actually it was 75` (she amends the last expense instead of adding one)

Or add the number to a group chat: she answers when spoken to or when a message is clearly a shared cost, and stays quiet on chatter.

## 2. No iPhone? The same Penny in the browser (2 minutes)

https://aunt-penny.vercel.app/try plays a group of four. Switch who you are, send the Chicago dinner receipt, tap what each person had in the poll, say `done`, ask `who owes what?`, then pay it back. Every reply comes from the same service that answers on iMessage. Under the chat: the model, its latency and tokens per second for the last reply.

## 3. Check the claims (2 minutes)

| What | Where |
|---|---|
| Live health, model ids, Linq status, counters | https://aunt-penny.vercel.app/api/health |
| Last five turns, redacted | https://aunt-penny.vercel.app/api/turns |
| Web brain (POST `{session, persona, text}`) | https://aunt-penny.vercel.app/api/brain |
| Every version and the feedback behind it | https://aunt-penny.vercel.app/progress |
| Every claim with its evidence and how to reproduce it | [CLAIMS.md](CLAIMS.md) |
| Minimum-transfer solver and its property tests | `src/lib/ledger/settle.ts`, `tests/ledger.test.ts` |
| The three settle plans side by side (31 / 6 / 4 on the ski cabin example), built in Shelled | https://aunt-penny.vercel.app/untangler, source in `untangler/` |
| Intent eval: cases, grader, results | `eval/` |
| Open models on Nebius Token Factory | `src/bot/llm.ts` (calls `https://api.tokenfactory.nebius.com/v1` with `NEBIUS_TEXT_MODEL` / `NEBIUS_VISION_MODEL` from env); `src/bot/nlu.ts`, `src/bot/receipt.ts` |
| Linq webhook: signature, dedupe, fast ACK | `src/app/api/linq/webhook/route.ts`, `src/channels/verify.ts`, `src/channels/linq.ts` |

Run it locally: `npm install && npm test` (38 tests, no network needed).
