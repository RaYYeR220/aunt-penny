import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { formatMoney, toMinor } from "@/lib/money";
import { splitEqual, splitItems, splitWeighted } from "@/lib/ledger/split";
import {
  balances,
  greedyTransfers,
  minTransfers,
  naiveTransferCount,
  pairwiseTransferCount,
  type Transfer,
} from "@/lib/ledger/settle";

const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);

function apply(bal: Record<string, number>, transfers: Transfer[]) {
  const out = { ...bal };
  for (const t of transfers) {
    out[t.from] = (out[t.from] ?? 0) + t.minor;
    out[t.to] = (out[t.to] ?? 0) - t.minor;
  }
  return out;
}

/** Independent exact solver (backtracking) used as the oracle for the subset DP. */
function bruteMin(values: number[]): number {
  const debt = values.filter((v) => v !== 0);
  const dfs = (start: number): number => {
    while (start < debt.length && debt[start] === 0) start++;
    if (start === debt.length) return 0;
    let best = Infinity;
    for (let i = start + 1; i < debt.length; i++) {
      if (debt[i] * debt[start] < 0) {
        debt[i] += debt[start];
        best = Math.min(best, 1 + dfs(start + 1));
        debt[i] -= debt[start];
      }
    }
    return best;
  };
  return dfs(0);
}

/** Random zero-sum balances over n members. */
const zeroSumBalances = (minN: number, maxN: number) =>
  fc.array(fc.integer({ min: -50_000, max: 50_000 }), { minLength: minN - 1, maxLength: maxN - 1 }).map((xs) => {
    const values = [...xs, -xs.reduce((a, b) => a + b, 0)];
    const bal: Record<string, number> = {};
    values.forEach((v, i) => (bal[`m${i}`] = v));
    return bal;
  });

describe("money", () => {
  it("formats per currency", () => {
    expect(formatMoney(31200, "PLN")).toBe("312 zł");
    expect(formatMoney(123450, "PLN")).toBe("1 234,50 zł");
    expect(formatMoney(1250, "EUR")).toBe("€12.50");
    expect(formatMoney(700, "USD")).toBe("$7");
    expect(formatMoney(320, "GBP")).toBe("£3.20");
  });
  it("converts to minor units without float noise", () => {
    expect(toMinor(12.345)).toBe(1235);
    expect(toMinor(0.1 + 0.2)).toBe(30);
    expect(toMinor(312)).toBe(31200);
  });
});

describe("split", () => {
  it("splits equally with deterministic remainders", () => {
    expect(splitEqual(1000, ["a", "b", "c"])).toEqual({ a: 334, b: 333, c: 333 });
  });
  it("always sums to the total", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 10_000_000 }),
        fc.array(fc.integer({ min: 1, max: 9 }), { minLength: 1, maxLength: 12 }),
        (total, weights) => {
          const part = splitWeighted(
            total,
            weights.map((weight, i) => ({ member: `m${i}`, weight })),
          );
          expect(sum(part)).toBe(total);
          for (const v of Object.values(part)) expect(v).toBeGreaterThanOrEqual(0);
        },
      ),
    );
  });
  it("shares unclaimed items with everyone and spreads tax pro rata", () => {
    const part = splitItems(
      [
        { minor: 6000, claimants: ["kasia"] },
        { minor: 3000, claimants: [] },
      ],
      ["kasia", "tomek", "marta"],
      900,
    );
    expect(sum(part)).toBe(9900);
    expect(part.kasia).toBe(7000 + 700); // 6000 + 1000 share, plus 7/9 of 900
    expect(part.tomek).toBe(1000 + 100);
  });
});

describe("settle", () => {
  it("nets expenses into balances that sum to zero", () => {
    const bal = balances([
      { id: "1", payer: "tomek", owed: { kasia: 10400, tomek: 10400, yehor: 10400 } },
      { id: "2", payer: "kasia", owed: splitEqual(18000, ["kasia", "tomek", "marta", "yehor"]) },
    ]);
    expect(sum(bal)).toBe(0);
    expect(bal.tomek).toBe(20800 - 4500);
  });

  it("finds the pairing a greedy pass can miss", () => {
    // Two independent pairs: optimum is 2 transfers.
    const bal = { a: -500, b: -700, c: 500, d: 700 };
    const plan = minTransfers(bal);
    expect(plan).toHaveLength(2);
    expect(Object.values(apply(bal, plan)).every((v) => v === 0)).toBe(true);
  });

  it("beats greedy on a known case", () => {
    const bal = { a: -7, b: -6, c: -5, d: 9, e: 5, f: 4 };
    expect(greedyTransfers(bal).length).toBeGreaterThan(minTransfers(bal).length);
    expect(minTransfers(bal)).toHaveLength(4);
  });

  it("matches the backtracking optimum and always settles everyone", () => {
    fc.assert(
      fc.property(zeroSumBalances(2, 8), (bal) => {
        const plan = minTransfers(bal);
        expect(plan.length).toBe(bruteMin(Object.values(bal)));
        expect(Object.values(apply(bal, plan)).every((v) => v === 0)).toBe(true);
        expect(plan.every((t) => t.minor > 0)).toBe(true);
      }),
      { numRuns: 300 },
    );
  });

  it("falls back to greedy above the exact limit and still settles", () => {
    fc.assert(
      fc.property(zeroSumBalances(20, 24), (bal) => {
        const plan = minTransfers(bal);
        expect(Object.values(apply(bal, plan)).every((v) => v === 0)).toBe(true);
      }),
      { numRuns: 20 },
    );
  });

  it("counts the do-it-by-hand baselines", () => {
    const expenses = [
      { id: "1", payer: "a", owed: { a: 100, b: 100, c: 100 } },
      { id: "2", payer: "b", owed: { a: 100, b: 100, c: 100 } },
    ];
    expect(naiveTransferCount(expenses)).toBe(4);
    expect(pairwiseTransferCount(expenses)).toBe(2); // a↔b nets out; c owes a and c owes b
    expect(minTransfers(balances(expenses))).toHaveLength(2);
  });
});

describe("ski cabin example (shared with the Untangler page)", () => {
  const all = ["Ava", "Ben", "Cleo", "Dan", "Eve", "Finn", "Gus"];
  const exp = (id: string, payer: string, dollars: number, who: string[]) => ({ id, payer, owed: splitEqual(toMinor(dollars), who) });
  const expenses = [
    exp("deposit", "Ben", 280, all),
    exp("groceries", "Finn", 20, ["Dan", "Ben"]),
    exp("cocoa", "Eve", 70, all),
    exp("dinner", "Cleo", 240, ["Ava", "Eve", "Dan", "Finn", "Ben", "Gus"]),
    exp("fuel", "Eve", 240, ["Cleo", "Eve", "Dan", "Ben", "Gus", "Finn"]),
    exp("wax", "Ava", 35, all),
  ];

  it("needs 31 paybacks one by one, 6 biggest-first, and exactly 4 at the minimum", () => {
    const bal = balances(expenses);
    expect(bal).toEqual({ Ava: -6000, Ben: 13500, Cleo: 14500, Dan: -14500, Eve: 17500, Finn: -11500, Gus: -13500 });
    expect(naiveTransferCount(expenses)).toBe(31);
    expect(greedyTransfers(bal)).toHaveLength(6);
    const best = minTransfers(bal);
    expect(best).toHaveLength(4);
    expect(Object.values(apply(bal, best)).every((v) => v === 0)).toBe(true);
  });
});
