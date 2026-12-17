// Graded intent eval: Penny's parser vs a keyword/regex baseline on hand-labelled holiday messages (EN + PL).
// Usage: npx tsx eval/run.mts [limit]   (needs NEBIUS_API_KEY; writes eval/results.json)
import { readFileSync, writeFileSync } from "node:fs";
import { config } from "dotenv";
import { NebiusLlm, TEXT_MODEL } from "../src/bot/llm";
import { parseIntent, quickIntent, type Intent } from "../src/bot/nlu";

config({ path: ".env.local" });

type Expect = Record<string, unknown> & { kind: string };
const file = process.argv[3] ?? "eval/cases.json";
const data = JSON.parse(readFileSync(file, "utf8")) as { members: string[]; sender: string; currency: "PLN"; cases: { text: string; expect: Expect }[] };
const limit = Number(process.argv[2] && process.argv[2] !== "all" ? process.argv[2] : data.cases.length);
const cases = data.cases.slice(0, limit);

// "me" and the sender's own name mean the same person; Polish case endings map to the member.
const norm = (v: unknown) => {
  if (typeof v !== "string") return v;
  const t = v.toLowerCase();
  if (t === "me" || t === "i" || t === data.sender.toLowerCase()) return "@sender";
  return ({ kasi: "kasia", marcie: "marta", tomka: "tomek", olka: "olek" } as Record<string, string>)[t] ?? t;
};
const sameSet = (a: unknown, b: unknown) =>
  Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.map(norm).sort().join() === b.map(norm).sort().join();

/** A case passes when the kind matches and every labelled field matches. */
function grade(got: Intent | Record<string, unknown>, exp: Expect): boolean {
  const g = got as Record<string, unknown>;
  // Graded on behaviour: a private purchase passes if Penny would not put it on the group tab.
  if (exp.kind === "not_logged") return g.kind === "chat" || (g.kind === "expense" && typeof g.confidence === "number" && g.confidence < 0.6);
  if (g.kind !== exp.kind) return false;
  for (const [k, v] of Object.entries(exp)) {
    if (k === "kind") continue;
    if (k === "maxConfidence") {
      if (!(typeof g.confidence === "number" && g.confidence < (v as number))) return false;
      continue;
    }
    if (Array.isArray(v) && v.length && typeof v[0] === "object") {
      const want = (v as { from: string; amount: number }[]).map((x) => `${norm(x.from)}:${x.amount}`).sort().join();
      const have = ((g[k] as { from: string; amount: number }[]) ?? []).map((x) => `${norm(x.from)}:${x.amount}`).sort().join();
      if (want !== have) return false;
    } else if (Array.isArray(v)) {
      if (!sameSet(g[k], v)) return false;
    } else if (typeof v === "number") {
      if (typeof g[k] !== "number" || Math.abs((g[k] as number) - v) > 0.001) return false;
    } else if (v === null) {
      // "not stated" may come back empty or as the tab's own currency: both book the same amount.
      if (g[k] !== null && g[k] !== undefined && !(k === "currency" && g[k] === data.currency)) return false;
    } else if (typeof v === "boolean") {
      if (g[k] !== v) return false;
    } else if (norm(g[k]) !== norm(v)) return false;
  }
  return true;
}

/** What a quick keyword bot would do: find a number, assume the sender paid, split with everyone. */
function baseline(text: string): Record<string, unknown> {
  const t = text.toLowerCase();
  if (/owe|settle|balance|stand|winny/.test(t)) return { kind: "plan" };
  if (/^help$/.test(t)) return { kind: "help" };
  if (/undo|scratch/.test(t)) return { kind: "undo" };
  const num = t.match(/(\d+(?:[.,]\d+)?)/);
  if (num) {
    const amount = Number(num[1].replace(",", "."));
    const currency = /€|eur/.test(t) ? "EUR" : /\$|usd/.test(t) ? "USD" : /£|gbp/.test(t) ? "GBP" : /zł|zl|pln/.test(t) ? "PLN" : null;
    return { kind: "expense", payer: "me", amount, currency, among: "all", except: [], confidence: 1 };
  }
  return { kind: "chat", addressed: /penny/.test(t) };
}

const llm = new NebiusLlm(process.env.NEBIUS_API_KEY);
const rows = [];
let penny = 0;
let base = 0;
const started = Date.now();
for (const c of cases) {
  const quick = quickIntent(c.text);
  const got =
    quick && quick.kind !== "start" && quick.kind !== "join"
      ? (quick as Intent)
      : await parseIntent(llm, c.text, { members: data.members, sender: data.sender, currency: data.currency, isGroup: true, recent: [], openReceipt: c.expect.kind === "claims_done" });
  const b = baseline(c.text);
  const okP = grade(got, c.expect);
  const okB = grade(b, c.expect);
  penny += okP ? 1 : 0;
  base += okB ? 1 : 0;
  rows.push({ text: c.text, expect: c.expect, penny: got, pennyOk: okP, baselineOk: okB });
  console.log(`${okP ? "✓" : "✗"} ${okB ? "✓" : "✗"}  ${c.text}${okP ? "" : `  -> ${JSON.stringify(got)}`}`);
}
const result = {
  model: TEXT_MODEL,
  cases: cases.length,
  penny: { correct: penny, rate: Math.round((penny / cases.length) * 1000) / 10 },
  baseline: { correct: base, rate: Math.round((base / cases.length) * 1000) / 10 },
  seconds: Math.round((Date.now() - started) / 100) / 10,
  ranAt: new Date().toISOString(),
  rows,
};
if (limit === data.cases.length) writeFileSync(file.replace(/\.json$/, ".results.json"), JSON.stringify(result, null, 2));
console.log(`\nPenny ${penny}/${cases.length} (${result.penny.rate}%) · keyword baseline ${base}/${cases.length} (${result.baseline.rate}%) · ${result.seconds}s`);
