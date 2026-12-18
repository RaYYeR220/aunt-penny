import { Suspense, type CSSProperties } from "react";
import Link from "next/link";
import { Footer, LiveStats, ModelBadge, Nav, StartButton, smsHref, VisitorCounter } from "@/components/site";
import { ThreadHero } from "@/components/ThreadHero";

const STEPS = [
  { verb: "Tell", text: "“I paid 312 for the turkey and wine, everyone except Maya.” Penny logs it with a tapback and splits it to the cent." },
  { verb: "Tap", text: "Send a receipt photo. Penny turns it into an iMessage poll and everyone taps what they had." },
  { verb: "Settle", text: "“Who owes what?” gets the fewest transfers that square everyone, each one ticked off as it's paid." },
];

const FACTS = [
  { title: "No app, no sign-up.", text: "She lives in the thread you already have. Friends without an iPhone follow the same tab on a web page." },
  { title: "Pay links where they're needed.", text: "Tell Penny your Venmo, Cash App or PayPal once. She passes it privately to whoever owes you, never into the group." },
  { title: "She never touches money.", text: "Penny keeps the tab and hands out the payment links. You pay each other the way you always do." },
];

const PLAN = [
  { from: "Leo", to: "Noah", amount: "$149" },
  { from: "Maya", to: "Noah", amount: "$14" },
  { from: "Maya", to: "Ava", amount: "$31" },
];

const d = (i: number) => ({ "--i": i }) as CSSProperties;

export default function Home() {
  const canText = smsHref("START") !== null;
  return (
    <>
      <Nav />
      <VisitorCounter />
      <main className="w-full flex-1">
        {/* hero: copy sits in the middle of the first screen, the live thread peeks in below it */}
        <section className="px-[18px] sm:px-8">
          <div className="mx-auto max-w-[1240px] pt-[clamp(72px,16.5svh,200px)] text-center">
            <h1
              className="rv mx-auto max-w-[11.8em] text-[44px] leading-none font-medium tracking-[-0.045em] text-balance sm:text-[clamp(56px,calc(5vw+8px),108px)] sm:leading-[0.98] sm:tracking-[-0.048em]"
              style={d(0)}
            >
              Who owes what, settled in the fewest transfers.
            </h1>
            <p className="rv mx-auto mt-6 max-w-[800px] text-balance text-[15px] leading-[1.55] text-ink-2 sm:mt-7 sm:text-[clamp(16px,calc(0.45vw+11px),19px)]" style={d(1)}>
              Add Aunt Penny to your iMessage group. Tell her who paid for what, send her the receipt, and ask who owes what. She answers with the fewest transfers that settle everyone.
            </p>
            <div className="rv mt-9 flex flex-wrap justify-center gap-2.5 sm:mt-10" style={d(2)}>
              {canText ? (
                <>
                  <StartButton />
                  <Link href="/try" className="btn btn-ghost">
                    Try it in the browser
                  </Link>
                </>
              ) : (
                <>
                  <Link href="/try" className="btn btn-primary">
                    Try it in the browser
                  </Link>
                  <a href="#how" className="btn btn-ghost">
                    How it works
                  </a>
                </>
              )}
            </div>
            <div className="rv mt-7 space-y-1.5 text-[12.5px] leading-[1.55] text-ink-3 sm:mt-8" style={d(3)}>
              <p className="mx-auto max-w-[300px] sm:max-w-none">
                <i className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-pos align-[1px] shadow-[0_0_0_3px_rgb(48_209_88/0.14)]" />
                Live on iMessage via Linq · every message read by an open model on Nebius
              </p>
              <p className="min-h-[1.55em]">
                <Suspense fallback={null}>
                  <LiveStats />
                </Suspense>
              </p>
            </div>
          </div>

          <div className="rv mt-[clamp(56px,10svh,120px)]" style={d(4)}>
            <ThreadHero />
          </div>
        </section>

        {/* the three verbs */}
        <section id="how" className="mx-auto mt-[clamp(120px,18svh,200px)] max-w-[1240px] scroll-mt-10 px-[18px] sm:px-8">
          <p className="text-[13px] text-ink-3">How it works</p>
          <div className="mt-8 grid gap-12 md:grid-cols-3 md:gap-10">
            {STEPS.map((s, i) => (
              <div key={s.verb} className="border-t border-line pt-7">
                <div className="font-mono text-[12px] text-ink-3">0{i + 1}</div>
                <h2 className="mt-5 text-[40px] leading-none font-medium tracking-[-0.045em]">{s.verb}</h2>
                <p className="mt-4 max-w-[34ch] text-[16px] leading-relaxed text-ink-2">{s.text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* the algorithm */}
        <section className="mx-auto mt-[clamp(120px,18svh,200px)] grid max-w-[1240px] items-center gap-14 px-[18px] sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:gap-20">
          <div >
            <h2 className="max-w-[12em] text-[40px] leading-[1.02] font-medium tracking-[-0.045em] text-balance sm:text-[56px]">
              Fewest transfers, worked out properly.
            </h2>
            <p className="mt-7 max-w-[560px] text-[17px] leading-relaxed text-ink-2">
              Most split apps match the biggest debtor with the biggest creditor and hope. Penny looks for every group of people whose debts cancel out among themselves, so the plan is the true minimum, not a good guess. The arithmetic is plain code in whole cents; the language model only reads what people write.
            </p>
            <a href="/untangler/" className="mt-7 inline-flex items-center gap-2 text-[15px] text-accent hover:underline">
              See it on a seven-person ski trip: 31 paybacks become 4 <span aria-hidden>→</span>
            </a>
          </div>
          <div className="rounded-[26px] border border-line bg-win p-6 sm:p-8">
            <div className="flex items-baseline justify-between gap-4 text-[13px] text-ink-3">
              <span>Christmas Eve</span>
              <span className="tabular">2 expenses · $492 · 4 people</span>
            </div>
            <div className="mt-8 grid grid-cols-2 gap-6 border-b border-line-2 pb-8">
              <div>
                <div className="text-[56px] leading-none font-medium tracking-[-0.05em] text-ink-3 tabular">5</div>
                <div className="mt-2 text-[13px] text-ink-3">transfers paying back one by one</div>
              </div>
              <div>
                <div className="text-[56px] leading-none font-medium tracking-[-0.05em] tabular">3</div>
                <div className="mt-2 text-[13px] text-ink-2">transfers with Penny</div>
              </div>
            </div>
            <ul className="mt-6 space-y-3 font-chat text-[15px]">
              {PLAN.map((t) => (
                <li key={`${t.from}-${t.to}`} className="flex items-center justify-between gap-4">
                  <span>
                    {t.from} <span className="text-ink-3">→</span> {t.to}
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="font-mono text-[14px] tabular">{t.amount}</span>
                    <span className="grid h-5 w-5 place-items-center rounded-[6px] bg-pos text-[11px] font-bold text-white" aria-label="paid">
                      ✓
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* the facts */}
        <section className="mx-auto mt-[clamp(120px,18svh,200px)] mb-[clamp(96px,14svh,160px)] max-w-[1240px] px-[18px] sm:px-8">
          <div className="grid gap-12 md:grid-cols-3 md:gap-10">
            {FACTS.map((f) => (
              <div key={f.title} className="border-t border-line pt-7">
                <h3 className="text-[19px] font-semibold tracking-[-0.02em]">{f.title}</h3>
                <p className="mt-3 max-w-[36ch] text-[15px] leading-relaxed text-ink-2">{f.text}</p>
              </div>
            ))}
          </div>
          <p className="mt-14 min-h-[1.5em]">
            <Suspense fallback={null}>
              <ModelBadge />
            </Suspense>
          </p>
        </section>
      </main>
      <Footer />
    </>
  );
}
