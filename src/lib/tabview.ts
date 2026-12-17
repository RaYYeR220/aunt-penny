import { balances, greedyTransfers, minTransfers, naiveTransferCount } from "@/lib/ledger/settle";
import { formatMoney, type Currency } from "@/lib/money";
import type { Store } from "@/store/types";

export type TabView = {
  name: string;
  code: string;
  currency: Currency;
  members: { id: string; name: string; balance: number }[];
  expenses: { id: string; payer: string; amountMinor: number; currency: Currency; baseMinor: number; description: string; split: number; at: Date }[];
  plan: { from: string; fromId: string; to: string; minor: number }[];
  receipt: { id: string; merchant: string | null; items: { name: string; amount: string; claimants: string[] }[] } | null;
  totalMinor: number;
  counts: { naive: number; greedy: number; penny: number };
};

/** Everything a tab page needs, computed from the ledger rows (no stored totals to drift). */
export async function loadTabView(store: Store, code: string, secret: string | undefined): Promise<TabView | null> {
  const tab = await store.getTabByCode(code);
  if (!tab || !secret || secret !== tab.secret) return null;
  const [members, exps, sets, open] = await Promise.all([
    store.listMembers(tab.id),
    store.listExpenses(tab.id),
    store.listSettlements(tab.id),
    store.getOpenReceipt(tab.id),
  ]);
  const name = new Map(members.map((m) => [m.id, m.name]));
  const bal = balances(
    exps.map((e) => ({ id: e.id, payer: e.payerMemberId, owed: e.owed })),
    sets.map((s) => ({ from: s.fromMemberId, to: s.toMemberId, minor: s.minor })),
  );
  const plan = minTransfers(bal);
  return {
    name: tab.name,
    code: tab.code,
    currency: tab.baseCurrency,
    members: members.map((m) => ({ id: m.id, name: m.name, balance: bal[m.id] ?? 0 })),
    expenses: exps
      .map((e) => ({
        id: e.id,
        payer: name.get(e.payerMemberId) ?? "?",
        amountMinor: e.amountMinor,
        currency: e.currency,
        baseMinor: e.baseMinor,
        description: e.description,
        split: Object.keys(e.owed).length,
        at: e.createdAt,
      }))
      .reverse(),
    plan: plan.map((t) => ({ from: name.get(t.from) ?? "?", fromId: t.from, to: name.get(t.to) ?? "?", minor: t.minor })),
    receipt: open
      ? {
          id: open.id,
          merchant: open.merchant,
          items: open.items.map((i) => ({ name: i.name, amount: formatMoney(i.minor, open.currency), claimants: i.claimants.map((c) => name.get(c) ?? "?") })),
        }
      : null,
    totalMinor: exps.reduce((a, e) => a + e.baseMinor, 0),
    counts: {
      naive: naiveTransferCount(exps.map((e) => ({ id: e.id, payer: e.payerMemberId, owed: e.owed }))),
      greedy: greedyTransfers(bal).length,
      penny: plan.length,
    },
  };
}
