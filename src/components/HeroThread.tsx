"use client";

import { useEffect, useState } from "react";

type Step =
  | { who: string; text: string; react?: string }
  | { who: "Penny"; text: string; id?: string }
  | { tick: string };

// Numbers are what the ledger engine computes for these two expenses among four people.
const SCRIPT: Step[] = [
  { who: "Tomek", text: "paid 312 for the carp and wine, everyone except Marta", react: "👍" },
  { who: "Penny", text: "Noted: Tomek paid 312 zł for the carp and wine, split 3 ways (not Marta)." },
  { who: "Kasia", text: "I got the tree, 180", react: "👍" },
  { who: "Marta", text: "who owes what?" },
  { who: "Penny", text: "The tab: 2 expenses, 492 zł, 4 people.\n3 transfers settle everyone." },
  { who: "Penny", text: "Olek → Tomek: 149 zł", id: "a" },
  { who: "Penny", text: "Marta → Tomek: 14 zł", id: "b" },
  { who: "Penny", text: "Marta → Kasia: 31 zł", id: "c" },
  { who: "Olek", text: "I paid Tomek back" },
  { tick: "a" },
  { who: "Marta", text: "sent both of mine" },
  { tick: "b" },
  { tick: "c" },
  { who: "Penny", text: "That's everyone square. Merry Christmas, my dears." },
];

export function HeroThread() {
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setShown(SCRIPT.length);
      return;
    }
    const delay = shown >= SCRIPT.length ? 4200 : "tick" in SCRIPT[Math.min(shown, SCRIPT.length - 1)] ? 650 : 1150;
    const t = setTimeout(() => setShown((s) => (s >= SCRIPT.length ? 0 : s + 1)), delay);
    return () => clearTimeout(t);
  }, [shown]);

  const visible = SCRIPT.slice(0, shown);
  const ticks = new Set(visible.flatMap((s) => ("tick" in s ? [s.tick] : [])));
  const lines = visible.filter((s): s is Exclude<Step, { tick: string }> => !("tick" in s));

  return (
    <div className="relative mx-auto w-full max-w-[400px] rounded-[34px] border border-line bg-card p-3 shadow-[0_30px_80px_-40px_rgba(22,20,15,0.35)]">
      <div className="flex items-center gap-3 border-b border-line px-3 pb-3 pt-1">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-ink text-[14px] font-semibold text-white">P</span>
        <div>
          <div className="text-[14px] font-semibold leading-tight">Christmas Eve</div>
          <div className="text-[12px] text-muted leading-tight">Kasia, Tomek, Marta, Olek, Aunt Penny</div>
        </div>
      </div>
      <div className="flex h-[440px] flex-col justify-end gap-1.5 overflow-hidden px-2 pb-1 pt-3">
        {lines.slice(-9).map((s, i) => {
          const penny = s.who === "Penny";
          const id = "id" in s ? s.id : undefined;
          const ticked = id && ticks.has(id);
          return (
            <div key={`${shown}-${i}-${s.text}`} className={`rise flex flex-col ${penny ? "items-start" : "items-end"}`}>
              {!penny && <span className="px-2 text-[10px] text-muted">{s.who}</span>}
              <div className="relative max-w-[86%]">
                <div
                  className={`whitespace-pre-wrap rounded-[18px] px-3 py-1.5 text-[13.5px] leading-snug ${
                    penny ? "bg-bubble-penny text-ink" : "bg-bubble-me text-white"
                  } ${id ? "font-mono text-[12.5px] tabular" : ""}`}
                >
                  {s.text}
                </div>
                {"react" in s && s.react && (
                  <span className="peel absolute -left-3 -top-2.5 grid h-6 w-6 place-items-center rounded-full bg-white text-[11px] shadow ring-1 ring-line">{s.react}</span>
                )}
                {ticked && <span className="peel absolute -right-5 -top-2 text-[24px] drop-shadow">✅</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
