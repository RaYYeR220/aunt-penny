import type { CSSProperties } from "react";
import { Footer, Nav, StartButton, VisitorCounter } from "@/components/site";
import { GroupChat } from "@/components/GroupChat";

export const metadata = { title: "Try Aunt Penny in your browser" };

const STEPS = [
  { who: "As Noah", say: "paid 312 for the turkey and wine, everyone except Maya" },
  { who: "As Ava", say: "I got the tree, 180" },
  { who: "Anyone", say: "who owes what?" },
];

export default function TryPage() {
  return (
    <>
      <Nav />
      <VisitorCounter />
      <main className="mx-auto grid w-full max-w-[1240px] flex-1 items-start gap-14 px-[18px] pb-[clamp(80px,12svh,140px)] pt-[clamp(24px,7svh,88px)] sm:px-8 lg:grid-cols-[1fr_480px] lg:gap-20">
        <section className="order-2 max-w-[540px] lg:order-1 lg:pt-6">
          <h1 className="rv text-[40px] leading-[1.02] font-medium tracking-[-0.045em] text-balance sm:text-[56px]">The same Penny, in a browser group chat.</h1>
          <p className="rv mt-6 text-[17px] leading-relaxed text-ink-2" style={{ "--i": 1 } as CSSProperties}>
            Play all four people at once. Switch who you are, say who paid for what, then ask who owes what. Every reply comes from the live service that answers on iMessage, with a real open model reading each message.
          </p>
          <ol className="rv mt-10 space-y-0 border-t border-line" style={{ "--i": 2 } as CSSProperties}>
            {STEPS.map((s, i) => (
              <li key={s.say} className="flex gap-5 border-b border-line-2 py-4 text-[15px]">
                <span className="pt-0.5 font-mono text-[12px] text-ink-3">0{i + 1}</span>
                <span>
                  <span className="text-ink-2">{s.who}: </span>“{s.say}”
                </span>
              </li>
            ))}
            <li className="flex gap-5 py-4 text-[15px]">
              <span className="pt-0.5 font-mono text-[12px] text-ink-3">04</span>
              <span className="text-ink-2">Pay it back one by one and watch the plan fill with ticks.</span>
            </li>
          </ol>
          <div className="rv mt-8" style={{ "--i": 3 } as CSSProperties}>
            <StartButton label="Or text her for real" />
          </div>
        </section>
        <div className="rv order-1 lg:order-2" style={{ "--i": 1 } as CSSProperties}>
          <GroupChat />
        </div>
      </main>
      <Footer />
    </>
  );
}
