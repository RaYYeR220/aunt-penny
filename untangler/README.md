# Penny's Untangler

A one-page companion to Aunt Penny, live at https://aunt-penny.vercel.app/untangler. Add people and shared costs, then compare three ways to settle side by side: one by one (every sharer pays each payer back), biggest first (largest debtor pays largest creditor) and fewest possible (the exact minimum, found by splitting people into the most groups whose balances cancel). A map shows who pays whom, and the Settle step ticks payments off. All state lives in the URL hash, so a plan can be shared by link. Nothing is sent to a server.

Built in [Shelled](https://app.shelled.ai) from a written spec (screens, states, the three algorithms and a seven-person example with its expected answers), then copied here. One change since: a shared link is now treated as untrusted input (`sanitize()` drops malformed state and anything past the 8-person cap, and the exact search falls back to biggest-first beyond 12 balances), added after a security review. The ski cabin example gives 31 / 6 / 4 transfers; Penny's own engine gives the same numbers (`tests/ledger.test.ts`, "ski cabin example").

```bash
cd untangler
npm install
npm run dev     # http://localhost:5181
npm run build   # writes ../public/untangler, served by the main app
```
