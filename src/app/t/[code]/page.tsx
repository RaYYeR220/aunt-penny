import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Footer, Nav } from "@/components/site";
import { getStore } from "@/store/pg";
import { loadTabView } from "@/lib/tabview";
import { formatMoney } from "@/lib/money";
import { TabActions } from "@/components/TabActions";

export const metadata = { title: "A tab kept by Aunt Penny", robots: { index: false } };

async function TabBody({ params, searchParams }: PageProps<"/t/[code]">) {
  const { code } = await params;
  const k = (await searchParams).k;
  const view = await loadTabView(getStore(), code, typeof k === "string" ? k : undefined);
  if (!view) notFound();
  const c = view.currency;
  return (
    <main className="mx-auto w-full max-w-[960px] px-6 pb-20 pt-4">
      <p className="font-mono text-[12px] text-muted">{view.code}</p>
      <h1 className="mt-1 text-[48px] leading-none font-semibold tracking-[-0.045em]">{view.name}</h1>
      <p className="mt-3 text-[16px] text-muted tabular">
        {view.expenses.length} expenses · {formatMoney(view.totalMinor, c)} · {view.members.length} people
      </p>

      <section className="mt-10 grid gap-6 md:grid-cols-2">
        <div className="rounded-3xl border border-line bg-card p-6">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">To settle everyone</h2>
          {view.plan.length === 0 ? (
            <p className="mt-4 text-[20px] font-semibold">Everyone's square.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {view.plan.map((t) => (
                <li key={`${t.from}-${t.to}`} className="flex items-baseline justify-between gap-4 text-[18px]">
                  <span>
                    {t.from} <span className="text-muted">→</span> {t.to}
                  </span>
                  <span className="font-mono tabular">{formatMoney(t.minor, c)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-6 border-t border-line pt-4 text-[13px] text-muted tabular">
            {view.counts.penny} transfer{view.counts.penny === 1 ? "" : "s"} · paying back one by one: {view.counts.naive} · largest-first matching: {view.counts.greedy}
          </p>
        </div>
        <div className="rounded-3xl border border-line bg-card p-6">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Where everyone stands</h2>
          <ul className="mt-4 space-y-2.5">
            {view.members.map((m) => (
              <li key={m.id} className="flex items-baseline justify-between text-[16px]">
                <span>{m.name}</span>
                <span className={`font-mono tabular ${m.balance > 0 ? "text-pine" : m.balance < 0 ? "text-accent" : "text-muted"}`}>
                  {m.balance > 0 ? "+" : ""}
                  {formatMoney(m.balance, c)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <TabActions
        code={view.code}
        k={typeof k === "string" ? k : ""}
        members={view.members.map((m) => ({ id: m.id, name: m.name }))}
        receipt={view.receipt}
        plan={view.plan.map((t) => ({ fromId: t.fromId, to: t.to, amount: formatMoney(t.minor, c) }))}
      />

      <section className="mt-10">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Expenses</h2>
        <ul className="mt-4 divide-y divide-line rounded-3xl border border-line bg-card">
          {view.expenses.map((e) => (
            <li key={e.id} className="flex items-baseline justify-between gap-4 px-6 py-3.5 text-[15px]">
              <span>
                <span className="font-medium">{e.payer}</span> <span className="text-muted">paid for</span> {e.description || "something"}
                <span className="text-muted"> · split {e.split}</span>
              </span>
              <span className="font-mono tabular">
                {formatMoney(e.amountMinor, e.currency)}
                {e.currency !== c && <span className="text-muted"> = {formatMoney(e.baseMinor, c)}</span>}
              </span>
            </li>
          ))}
          {view.expenses.length === 0 && <li className="px-6 py-6 text-muted">Nothing yet.</li>}
        </ul>
      </section>
    </main>
  );
}

export default function TabPage(props: PageProps<"/t/[code]">) {
  return (
    <>
      <Nav />
      <Suspense fallback={<main className="mx-auto w-full max-w-[960px] px-6 pt-10 text-muted">Opening the tab…</main>}>
        <TabBody {...props} />
      </Suspense>
      <Footer />
    </>
  );
}
