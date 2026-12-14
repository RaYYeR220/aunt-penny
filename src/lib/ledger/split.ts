export type Share = { member: string; weight: number };

/**
 * Largest-remainder allocation of `total` minor units across weighted members.
 * The result always sums to `total` exactly; ties go to the earlier member in the list.
 */
export function splitWeighted(total: number, shares: Share[]): Record<string, number> {
  if (!Number.isInteger(total) || total < 0) throw new Error("total must be a non-negative integer");
  const live = shares.filter((s) => s.weight > 0);
  if (live.length === 0) throw new Error("nobody to split between");
  const weightSum = live.reduce((acc, s) => acc + s.weight, 0);
  const rows = live.map((s, index) => {
    const exact = (total * s.weight) / weightSum;
    const floor = Math.floor(exact);
    return { member: s.member, floor, remainder: exact - floor, index };
  });
  let left = total - rows.reduce((acc, r) => acc + r.floor, 0);
  const order = [...rows].sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const row of order) {
    if (left <= 0) break;
    row.floor += 1;
    left -= 1;
  }
  const out: Record<string, number> = {};
  for (const row of rows) out[row.member] = (out[row.member] ?? 0) + row.floor;
  return out;
}

export function splitEqual(total: number, members: string[]): Record<string, number> {
  const unique = [...new Set(members)];
  return splitWeighted(
    total,
    unique.map((member) => ({ member, weight: 1 })),
  );
}

export type ClaimedItem = { minor: number; claimants: string[] };

/**
 * Splits receipt items by who claimed them. Unclaimed items are shared by `everyone`.
 * `extraMinor` (tax, tip, service, rounding to the printed total) is spread pro rata to item subtotals;
 * a negative `extraMinor` (discount) is spread the same way.
 */
export function splitItems(items: ClaimedItem[], everyone: string[], extraMinor = 0): Record<string, number> {
  const out: Record<string, number> = {};
  const add = (part: Record<string, number>) => {
    for (const [member, minor] of Object.entries(part)) out[member] = (out[member] ?? 0) + minor;
  };
  for (const item of items) {
    const who = item.claimants.length > 0 ? item.claimants : everyone;
    add(splitEqual(item.minor, who));
  }
  if (extraMinor !== 0) {
    const base = Object.entries(out).map(([member, minor]) => ({ member, weight: minor }));
    const usable = base.some((s) => s.weight > 0) ? base : everyone.map((member) => ({ member, weight: 1 }));
    const part = splitWeighted(Math.abs(extraMinor), usable);
    for (const [member, minor] of Object.entries(part)) {
      out[member] = (out[member] ?? 0) + Math.sign(extraMinor) * minor;
    }
  }
  return out;
}
