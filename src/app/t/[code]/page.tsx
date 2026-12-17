import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Footer, Nav } from "@/components/site";
import { getStore } from "@/store/pg";
import { loadTabView } from "@/lib/tabview";
import { formatMoney } from "@/lib/money";
import { TabActions } from "@/components/TabActions";

export const metadata = { title: "A tab kept by Aunt Penny", robots: { index: false } };

const label = "text-[12px] font-medium uppercase tracking-[0.1em] text-ink-3";
const card = "rounded-[26px] border border-line bg-win p-6 sm:p-7";

async function TabBody({ params, searchParams }: PageProps<"/t/[code]">) {
  const { code } = await params;
  const k = (await searchParams).k;
  const view = await loadTabView(getStore(), code, typeof k === "string" ? k : undefined);
  if (!view) notFound();
  const c = view.currency;
  return (
    <main className="mx-auto w-full max-w-[980px] flex-1 px-[18px] pb-28 pt-[clamp(32px,8svh,96px)] sm:px-8">
      <p className="font-mono text-[12px] text-ink-3">{view.code}</p>
      <h1 className="mt-2 text-[44px] leading-none font-medium tracking-[-0.045em] sm:text-[64px]">{view.name}</h1>
      <p className="mt-4 text-[16px] text-ink-2 tabular">
        {view.expenses.length} expenses · {formatMoney(view.totalMinor, c)} · {view.members.length} people
      </p>

      <section className="mt-14 grid gap-5 md:grid-cols-2">
        <div className={card}>
          <h2 className={label}>To settle everyone</h2>
          {view.plan.length === 0 ? (
            <p className="mt-5 text-[22px] font-medium tracking-[-0.02em]">Everyone&apos;s square.</p>
          ) : (
            <ul className="mt-5 space-y-3.5">
              {view.plan.map((t) => (
                <li key={`${t.from}-${t.to}`} className="flex items-baseline justify-between gap-4 font-chat text-[17px]">
                  <span>
                    {t.from} <span className="text-ink-3">→</span> {t.to}
                  </span>
                  <span className="font-mono text-[15px] tabular">{formatMoney(t.minor, c)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-7 border-t border-line-2 pt-4 text-[13px] text-ink-3 tabular">
            {view.counts.penny} transfer{view.counts.penny === 1 ? "" : "s"} · paying back one by one: {view.counts.naive} · largest-first matching: {view.counts.greedy}
          </p>
        </div>
        <div className={card}>
          <h2 className={label}>Where everyone stands</h2>
          <ul className="mt-5 space-y-3">
            {view.members.map((m) => (
              <li key={m.id} className="flex items-baseline justify-between font-chat text-[16px]">
                <span>{m.name}</span>
                <span className={`font-mono text-[15px] tabular ${m.balance > 0 ? "text-pos" : m.balance < 0 ? "text-neg" : "text-ink-3"}`}>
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

      <section className="mt-14">
        <h2 className={label}>Expenses</h2>
        <ul className="mt-5 divide-y divide-line-2 rounded-[26px] border border-line bg-win">
          {view.expenses.map((e) => (
            <li key={e.id} className="flex items-baseline justify-between gap-4 px-6 py-4 text-[15px]">
              <span>
                <span className="font-semibold">{e.payer}</span> <span className="text-ink-3">paid for</span> {e.description || "something"}
                <span className="text-ink-3"> · split {e.split}</span>
              </span>
              <span className="shrink-0 font-mono text-[14px] tabular">
                {formatMoney(e.amountMinor, e.currency)}
                {e.currency !== c && <span className="text-ink-3"> = {formatMoney(e.baseMinor, c)}</span>}
              </span>
            </li>
          ))}
          {view.expenses.length === 0 && <li className="px-6 py-6 text-ink-3">Nothing yet.</li>}
        </ul>
      </section>
    </main>
  );
}

export default function TabPage(props: PageProps<"/t/[code]">) {
  return (
    <>
      <Nav />
      <Suspense fallback={<main className="mx-auto w-full max-w-[980px] flex-1 px-[18px] pt-16 text-ink-3 sm:px-8">Opening the tab…</main>}>
        <TabBody {...props} />
      </Suspense>
      <Footer />
    </>
  );
}
