# Claims and how to check them

Every public statement about Aunt Penny, the evidence behind it, and how to reproduce it.

| Claim | Status | Evidence | Reproduce |
|---|---|---|---|
| Penny settles a tab in the provably minimum number of transfers | REPRODUCIBLE | `src/lib/ledger/settle.ts` (subset DP, `k − g` transfers); property test against an independent backtracking solver on 300 random tabs | `npm test` → `tests/ledger.test.ts` |
| Every split sums to the total exactly, to the cent | REPRODUCIBLE | largest-remainder allocation in `src/lib/ledger/split.ts`; fast-check property test | `npm test` |
| Penny understands holiday expense messages (English, plus some Polish) | REPRODUCIBLE | 39/40 (97.5%) on `eval/cases.json` (prompt tuned on it); 15/15 on `eval/holdout.json` (one prompt fix, "amounts are never converted", came from a miss on this set, so it is no longer clean); **12/12 on `eval/holdout2.json`, written after the last prompt change and run once, untuned**. A keyword parser scores 13/40, 2/15 and 2/12 | `npx tsx eval/run.mts all eval/cases.json` (or `holdout.json`, `holdout2.json`; needs `NEBIUS_API_KEY`); results in `eval/*.results.json` |
| The model never does arithmetic | REPRODUCIBLE | the model returns a zod-validated intent (`src/bot/nlu.ts`); all money math is in `src/lib/` on integer minor units | read `src/bot/handle.ts` |
| Receipts are read in about 1.5 s by an open model | VERIFIED-LIVE | `Qwen/Qwen3.8-27B` on Nebius Token Factory; latency and tokens/s are logged per call and shown under the browser chat | `/try` → send a sample receipt |
| Every message is read by an open model on Nebius | VERIFIED-LIVE | `src/bot/llm.ts`; `/api/health` lists the model ids; the badge under `/try` shows the live call | `GET /api/health` |
| Duplicate webhook deliveries are ignored; forged or stale ones rejected | REPRODUCIBLE | `src/channels/verify.ts`, `claimEvent` in the store; tests for valid, forged and 301-second-old signatures | `npm test` → `tests/bot.test.ts` |
| Pay details are only shown to the person who owes them | REPRODUCIBLE | `onPlan` in `src/bot/handle.ts`; tests "pay details stay private" and "pay details in direct threads" | `npm test` |
| Phones, emails, IBANs, @handles and pay links are redacted from the public turn log | REPRODUCIBLE | `redact()` in `src/channels/verify.ts`; tests | `npm test`, `GET /api/turns` |

## Not claimed

- Penny does not move money, hold funds, or confirm that a bank transfer arrived; "I paid Noah back" is taken at the sender's word.
- One message with two payers ("Maya and I paid 50 each") is logged as one payment of the total; split it into two messages. This is the remaining miss in the eval.
- Groups larger than 16 people with a non-zero balance get greedy matching, not the proven minimum.
- SMS and RCS members don't see polls, stickers or effects.
