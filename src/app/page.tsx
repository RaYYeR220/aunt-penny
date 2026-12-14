import { Suspense } from "react";
import Link from "next/link";
import { Footer, LiveStats, ModelBadge, Nav, StartButton } from "@/components/site";
import { HeroThread } from "@/components/HeroThread";

const STEPS = [
  { verb: "Tell", text: "“I paid 312 for the carp and wine, everyone except Marta.” Penny logs it with a tapback and splits it to the grosz." },
  { verb: "Tap", text: "Send a receipt photo. Penny turns it into an iMessage poll and everyone taps what they had." },
  { verb: "Settle", text: "“Who owes what?” gets the fewest transfers that square everyone, each one ticked off as it's paid." },
];

export default function Home() {
  return (
    <>
      <Nav />
      <main className="mx-auto w-full max-w-[1200px] px-6">
        <section className="grid items-center gap-14 pb-20 pt-10 lg:grid-cols-[1.1fr_1fr] lg:pt-16">
          <div>
            <h1 className="text-[64px] leading-[0.98] font-semibold tracking-[-0.05em] sm:text-[84px]">
              The aunt who remembers who paid.
            </h1>
            <p className="mt-6 max-w-[520px] text-[19px] leading-relaxed text-muted">
              Add Aunt Penny to your iMessage group. Tell her who paid for what, send her the receipt, and ask who owes what. She answers with the fewest transfers that settle everyone.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <StartButton />
              <Link href="/try" className="rounded-full border border-line px-5 py-3 text-[15px] font-medium hover:border-ink/30">
                Try it in the browser
              </Link>
            </div>
            <p className="mt-6 text-[13px] text-muted">
              <Suspense fallback={null}>
                <LiveStats />
              </Suspense>
            </p>
          </div>
          <HeroThread />
        </section>

        <section className="grid gap-px overflow-hidden rounded-3xl border border-line bg-line md:grid-cols-3">
          {STEPS.map((s, i) => (
            <div key={s.verb} className="bg-ground p-7">
              <div className="font-mono text-[12px] text-muted">0{i + 1}</div>
              <h2 className="mt-3 text-[28px] font-semibold tracking-[-0.03em]">{s.verb}</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">{s.text}</p>
            </div>
          ))}
        </section>

        <section className="grid gap-10 py-20 md:grid-cols-2">
          <div>
            <h2 className="text-[36px] leading-[1.05] font-semibold tracking-[-0.04em]">Fewest transfers, worked out properly.</h2>
            <p className="mt-4 text-[16px] leading-relaxed text-muted">
              Most split apps match the biggest debtor with the biggest creditor and hope. Penny looks for every group of people whose debts cancel out among themselves, so the plan is the true minimum, not a good guess. The arithmetic is plain code with whole grosze; the language model only reads what people write.
            </p>
          </div>
          <div className="space-y-4 text-[15px] leading-relaxed">
            <p>
              <span className="font-semibold">No app, no sign-up.</span> She lives in the thread you already have. Friends without an iPhone follow the same tab on a web page.
            </p>
            <p>
              <span className="font-semibold">Pay links where they're needed.</span> Tell Penny your Revolut, PayPal or IBAN once, in a direct message. She puts it next to the transfers owed to you, nowhere else.
            </p>
            <p>
              <span className="font-semibold">She never touches money.</span> Penny keeps the tab and hands out the payment links. You pay each other the way you always do.
            </p>
            <p className="pt-2">
              <Suspense fallback={null}>
                <ModelBadge />
              </Suspense>
            </p>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
