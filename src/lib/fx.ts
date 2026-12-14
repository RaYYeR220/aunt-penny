import type { Currency } from "./money";

const cache = new Map<string, { rate: number; at: number }>();
const TTL_MS = 6 * 60 * 60 * 1000;

/** ECB reference rates via the Frankfurter API: 1 `from` = rate `to`. */
export async function ecbRate(from: Currency, to: Currency): Promise<number> {
  if (from === to) return 1;
  const key = `${from}>${to}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.rate;
  const res = await fetch(`https://api.frankfurter.dev/v1/latest?base=${from}&symbols=${to}`, { signal: AbortSignal.timeout(4000) });
  if (!res.ok) throw new Error(`fx ${res.status}`);
  const body = (await res.json()) as { rates: Record<string, number> };
  const rate = body.rates[to];
  if (!rate) throw new Error(`no rate ${from}>${to}`);
  cache.set(key, { rate, at: Date.now() });
  return rate;
}
