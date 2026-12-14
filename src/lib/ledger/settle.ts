export type Transfer = { from: string; to: string; minor: number };
export type Expense = { id: string; payer: string; owed: Record<string, number> };
export type Settlement = { from: string; to: string; minor: number };

/** Net position per member: positive means the group owes them, negative means they owe the group. */
export function balances(expenses: Expense[], settlements: Settlement[] = []): Record<string, number> {
  const bal: Record<string, number> = {};
  const bump = (member: string, minor: number) => {
    bal[member] = (bal[member] ?? 0) + minor;
  };
  for (const e of expenses) {
    const total = Object.values(e.owed).reduce((a, b) => a + b, 0);
    bump(e.payer, total);
    for (const [member, minor] of Object.entries(e.owed)) bump(member, -minor);
  }
  for (const s of settlements) {
    bump(s.from, s.minor);
    bump(s.to, -s.minor);
  }
  return bal;
}

/** Pairs the largest debtor with the largest creditor until everyone is square. At most n-1 transfers. */
export function greedyTransfers(bal: Record<string, number>): Transfer[] {
  const debtors = Object.entries(bal)
    .filter(([, v]) => v < 0)
    .map(([m, v]) => ({ m, v: -v }));
  const creditors = Object.entries(bal)
    .filter(([, v]) => v > 0)
    .map(([m, v]) => ({ m, v }));
  const out: Transfer[] = [];
  while (debtors.length && creditors.length) {
    debtors.sort((a, b) => b.v - a.v || a.m.localeCompare(b.m));
    creditors.sort((a, b) => b.v - a.v || a.m.localeCompare(b.m));
    const d = debtors[0];
    const c = creditors[0];
    const minor = Math.min(d.v, c.v);
    if (minor > 0) out.push({ from: d.m, to: c.m, minor });
    d.v -= minor;
    c.v -= minor;
    if (d.v === 0) debtors.shift();
    if (c.v === 0) creditors.shift();
  }
  return out;
}

export const EXACT_LIMIT = 16;

/**
 * Provably minimal number of transfers. With k members carrying a non-zero balance, the optimum is
 * k − g, where g is the largest number of disjoint groups whose balances each sum to zero.
 * Found by dynamic programming over subsets (O(2^k · k)); above EXACT_LIMIT members it falls back to greedy.
 */
export function minTransfers(bal: Record<string, number>): Transfer[] {
  const members = Object.keys(bal)
    .filter((m) => bal[m] !== 0)
    .sort();
  const k = members.length;
  if (k === 0) return [];
  if (k > EXACT_LIMIT) return greedyTransfers(bal);

  const values = members.map((m) => bal[m]);
  const full = (1 << k) - 1;
  const sum = new Array<number>(1 << k).fill(0);
  for (let mask = 1; mask <= full; mask++) {
    const low = mask & -mask;
    const bit = 31 - Math.clz32(low);
    sum[mask] = sum[mask ^ low] + values[bit];
  }
  // groups[mask] = max number of zero-sum groups the members in `mask` can be cut into (mask itself sums to 0).
  const groups = new Int8Array(1 << k).fill(-1);
  const parent = new Int32Array(1 << k).fill(-1);
  groups[0] = 0;
  for (let mask = 1; mask <= full; mask++) {
    if (sum[mask] !== 0) continue;
    // Anchor on the lowest member so each partition is enumerated once.
    const low = mask & -mask;
    const rest = mask ^ low;
    let best = -1;
    let bestPart = -1;
    // Enumerate the zero-sum block containing `low`: low | sub, where sub ⊆ rest.
    for (let sub = rest; ; sub = (sub - 1) & rest) {
      const block = sub | low;
      if (sum[block] === 0) {
        const remaining = mask ^ block;
        if (groups[remaining] >= 0 && groups[remaining] + 1 > best) {
          best = groups[remaining] + 1;
          bestPart = block;
        }
      }
      if (sub === 0) break;
    }
    groups[mask] = best;
    parent[mask] = bestPart;
  }
  if (groups[full] < 0) return greedyTransfers(bal); // balances do not net to zero: never invent money

  const out: Transfer[] = [];
  let mask = full;
  while (mask) {
    const block = parent[mask];
    const sub: Record<string, number> = {};
    for (let i = 0; i < k; i++) if (block & (1 << i)) sub[members[i]] = values[i];
    out.push(...greedyTransfers(sub));
    mask ^= block;
  }
  return out;
}

/** What people do without a tool: every participant pays every payer back, per expense. */
export function naiveTransferCount(expenses: Expense[]): number {
  let n = 0;
  for (const e of expenses) {
    for (const [member, minor] of Object.entries(e.owed)) if (member !== e.payer && minor > 0) n++;
  }
  return n;
}

/** Pairwise netting: one transfer per pair of people who owe each other anything, after netting both ways. */
export function pairwiseTransferCount(expenses: Expense[]): number {
  const pair = new Map<string, number>();
  for (const e of expenses) {
    for (const [member, minor] of Object.entries(e.owed)) {
      if (member === e.payer || minor === 0) continue;
      const [a, b] = [member, e.payer].sort();
      const key = `${a}\u0000${b}`;
      const signed = member === a ? minor : -minor;
      pair.set(key, (pair.get(key) ?? 0) + signed);
    }
  }
  let n = 0;
  for (const v of pair.values()) if (v !== 0) n++;
  return n;
}
