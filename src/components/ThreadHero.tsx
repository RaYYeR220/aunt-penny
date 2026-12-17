"use client";

import { useEffect, useRef } from "react";

const THUMB =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1 21h4V9H1v12zm22-11c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L14.17 1 7.59 7.59C7.22 7.95 7 8.45 7 9v10c0 1.1.9 2 2 2h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2z"/></svg>';
const TICK =
  '<svg viewBox="0 0 34 34" aria-hidden="true"><rect x="1.5" y="1.5" width="31" height="31" rx="8.5" fill="#fff"/><rect x="4" y="4" width="26" height="26" rx="6.5" fill="#30d158"/><path d="m10.5 17.4 4.4 4.3 8.6-9.2" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export const THUMB_SVG = THUMB;
export const TICK_SVG = TICK;

type Msg = { ts?: true; from?: string; ini?: string; me?: true; p?: true; x?: true; tb?: true; html: string };

// The Christmas Eve tab. Every number is what the ledger engine computes for these two expenses:
// Noah 312 split Noah/Ava/Leo, Ava 180 split four ways → Leo→Noah 149, Maya→Noah 14, Maya→Ava 31.
const PENNY = { from: "Aunt Penny", ini: "AP", p: true } as const;
const MSG: Record<string, Msg> = {
  ts: { ts: true, html: "<b>Today</b> 6:42 PM" },
  m1: { from: "Noah", ini: "N", html: "paid 312 for the turkey and wine, everyone except Maya", tb: true },
  m2: { ...PENNY, html: "Noted: Noah paid $312 for the turkey and wine, split 3 ways (not Maya)." },
  m3: { me: true, html: "180 for the tree, split between all four of us", tb: true },
  m4: { ...PENNY, html: "Noted: Ava paid $180 for the tree, split 4 ways." },
  m5: { from: "Maya", ini: "M", html: "who owes what?" },
  m6: { ...PENNY, html: "The tab: 2 expenses, $492, 4 people.<br>3 transfers settle everyone. Paying back one by one would take 5." },
  t1: { ...PENNY, x: true, html: "Leo → Noah: <b>$149</b>" },
  t2: { ...PENNY, x: true, html: "Maya → Noah: <b>$14</b>" },
  t3: { ...PENNY, x: true, html: "Maya → Ava: <b>$31</b>" },
  m7: { from: "Leo", ini: "L", html: "I paid Noah back" },
  m8: { from: "Maya", ini: "M", html: "I paid Noah back" },
  m9: { from: "Maya", ini: "M", html: "I paid Ava back" },
  m10: { ...PENNY, html: "That’s everyone square. Merry Christmas, my dears." },
};
const ORDER = ["ts", "m1", "m2", "m3", "m4", "m5", "m6", "t1", "t2", "t3", "m7", "m8", "m9", "m10"];
const STEP_AT: Record<string, number> = { m1: 0, m5: 1, m7: 2, m10: 3 };
const XFERS = ["t1", "t2", "t3"];

// Timeline in seconds. The history opens quickly, then the settle-up plays at reading pace.
const SCRIPT: [number, string][] = [
  [0.1, "ts"], [0.3, "m1"], [0.75, "tb:m1"], [0.9, "typing"], [1.3, "m2"],
  [1.7, "m3"], [2.05, "tb:m3"], [2.1, "typing"], [2.45, "m4"],
  [2.85, "m5"], [3.05, "typing"], [3.45, "m6"], [3.75, "t1"], [3.95, "t2"], [4.15, "t3"],
  [6.6, "m7"], [7.2, "peel:t1"], [8.4, "m8"], [9.0, "peel:t2"], [10.1, "m9"], [10.7, "peel:t3"], [11.1, "square"],
  [19.5, "reset"],
];

const CONFETTI = ["#2f6df6", "#edebe6", "#30d158", "#ffd60a", "#ff6b5e"];

/** Confetti that falls inside `host` only (the chat window), drawn on `canvas`. Returns a stop function. */
export function fireConfetti(canvas: HTMLCanvasElement, host: HTMLElement): () => void {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const d = window.devicePixelRatio || 1;
  const W = host.clientWidth;
  const H = host.clientHeight;
  canvas.width = W * d;
  canvas.height = H * d;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  const parts = Array.from({ length: 110 }, () => ({
    x: W * (0.15 + Math.random() * 0.7),
    y: -10 - Math.random() * 120,
    vx: (Math.random() - 0.5) * 1.6,
    vy: 1.2 + Math.random() * 2.2,
    r: Math.random() * 6.28,
    vr: (Math.random() - 0.5) * 0.22,
    w: 3 + Math.random() * 3,
    h: 7 + Math.random() * 5,
    c: CONFETTI[(Math.random() * CONFETTI.length) | 0],
    ph: Math.random() * 6.28,
  }));
  const t0 = performance.now();
  let raf = 0;
  const tick = (now: number) => {
    ctx.clearRect(0, 0, W, H);
    const age = (now - t0) / 1000;
    let alive = 0;
    for (const p of parts) {
      p.y += p.vy;
      p.x += p.vx + Math.sin(age * 3 + p.ph) * 0.5;
      p.r += p.vr;
      const a = Math.max(0, Math.min(1, 3.4 - age));
      if (a <= 0 || p.y > H + 20) continue;
      alive++;
      ctx.save();
      ctx.globalAlpha = a * 0.9;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.scale(1, Math.cos(age * 5 + p.ph));
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    if (alive) raf = requestAnimationFrame(tick);
    else ctx.clearRect(0, 0, W, H);
  };
  raf = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(raf);
    ctx.clearRect(0, 0, W, H);
  };
}

const ChatGlyph = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M8 1.8c3.6 0 6.5 2.4 6.5 5.4S11.6 12.6 8 12.6c-.65 0-1.28-.07-1.88-.22L2.9 14.2l.65-2.7C2.27 10.5 1.5 8.95 1.5 7.2 1.5 4.2 4.4 1.8 8 1.8Z"
      stroke="currentColor"
      strokeWidth="1.3"
    />
  </svg>
);

/** The hero: a live iMessage group thread replaying the product on a loop. Tap a transfer to peel the ✅ yourself. */
export function ThreadHero() {
  const winRef = useRef<HTMLDivElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<HTMLDivElement>(null);
  const stepsRef = useRef<HTMLOListElement>(null);
  const fxRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const win = winRef.current;
    const thread = threadRef.current;
    const stream = streamRef.current;
    const stepsEl = stepsRef.current;
    const fx = fxRef.current;
    if (!win || !thread || !stream || !stepsEl || !fx) return;

    const RM = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let timers: number[] = [];
    let last: HTMLElement | null = null;
    let typingRow: HTMLElement | null = null;
    let userMode = false;
    let idleT = 0;
    let squared = false;
    let stopConfetti = () => {};
    const rows: Record<string, HTMLElement> = {};

    const sender = (m: Msg) => (m.ts ? "_ts" : m.me ? "_me" : m.from);
    const msgOf = (el: HTMLElement | null) => (el?.dataset.id ? MSG[el.dataset.id] : undefined);
    const later = (sec: number, fn: () => void) => timers.push(window.setTimeout(fn, sec * 1000));
    const stopAll = () => {
      timers.forEach(clearTimeout);
      timers = [];
    };

    function setStep(n: number) {
      Array.from(stepsEl!.children).forEach((li, i) => {
        li.className = i < n ? "done" : i === n ? "on" : "";
      });
    }

    function makeRow(id: string) {
      const m = MSG[id];
      const r = document.createElement("div");
      r.className = "ht-row" + (m.me ? " me" : "") + (m.x ? " ht-xfer" : "") + (m.tb ? " tbrow" : "");
      r.dataset.id = id;
      const inn = document.createElement("div");
      inn.className = "in" + (m.ts ? " ht-ts" : "");
      if (m.ts) {
        inn.innerHTML = m.html;
        r.appendChild(inn);
        return r;
      }
      const prev = msgOf(last);
      const newRun = !prev || sender(prev) !== sender(m);
      if (newRun) r.classList.add("first");
      let h = "";
      if (!m.me) h += `<div class="im-av${m.p ? " p" : ""}">${m.ini}</div>`;
      h +=
        `<div class="im-col">${newRun && !m.me ? `<div class="im-who">${m.from}</div>` : ""}` +
        `<div class="im-bub"${m.x ? ' role="button" tabindex="0" aria-label="Mark this transfer paid"' : ""}>${m.html}` +
        (m.tb ? `<span class="im-tb">${THUMB}</span>` : "") +
        (m.x ? `<span class="im-sticker">${TICK}</span>` : "") +
        `</div></div>`;
      inn.innerHTML = h;
      r.appendChild(inn);
      if (m.x) {
        const bub = r.querySelector<HTMLElement>(".im-bub")!;
        bub.addEventListener("click", () => userPeel(id));
        bub.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            userPeel(id);
          }
        });
      }
      return r;
    }

    function removeTyping() {
      if (!typingRow) return;
      typingRow.remove();
      typingRow = null;
      if (last && !msgOf(last)?.ts) last.classList.add("tail");
    }

    function add(id: string, instant = false) {
      removeTyping();
      const m = MSG[id];
      const r = makeRow(id);
      const prev = msgOf(last);
      if (last && prev && !m.ts && sender(prev) === sender(m)) last.classList.remove("tail");
      if (!m.ts) r.classList.add("tail");
      stream!.appendChild(r);
      rows[id] = r;
      last = r;
      if (instant) r.classList.add("on", "settled");
      else {
        void r.getBoundingClientRect();
        r.classList.add("on");
        later(0.56, () => r.classList.add("settled"));
      }
      if (id in STEP_AT) setStep(STEP_AT[id]);
    }

    function typing() {
      removeTyping();
      const r = document.createElement("div");
      const cont = !!msgOf(last)?.p;
      r.className = "ht-row tail" + (cont ? "" : " first");
      r.innerHTML =
        '<div class="in"><div class="im-av p">AP</div><div class="im-col"><div class="im-bub im-typing"><i></i><i></i><i></i></div></div></div>';
      if (cont && last) last.classList.remove("tail");
      stream!.appendChild(r);
      void r.getBoundingClientRect();
      r.classList.add("on");
      typingRow = r;
    }

    function tapback(id: string) {
      rows[id]?.querySelector(".im-tb")?.classList.add("on");
    }

    function peel(id: string, on = true) {
      const r = rows[id];
      if (!r) return;
      r.classList.toggle("paid", on);
      r.querySelector(".im-sticker")?.classList.toggle("on", on);
    }

    function square() {
      squared = true;
      typing();
      later(0.65, () => {
        add("m10");
        stopConfetti();
        stopConfetti = fireConfetti(fx!, win!);
      });
    }

    function run(cmd: string) {
      if (cmd === "typing") return typing();
      if (cmd === "reset") return reset(true);
      if (cmd === "square") return square();
      const [a, b] = cmd.split(":");
      if (a === "tb") return tapback(b);
      if (a === "peel") return peel(b);
      add(cmd);
    }

    function play(offset = 0) {
      stopAll();
      SCRIPT.forEach(([t, c]) => later(t + offset, () => run(c)));
    }

    function clear() {
      stream!.replaceChildren();
      last = null;
      typingRow = null;
      squared = false;
      for (const k in rows) delete rows[k];
      setStep(-1);
    }

    function reset(replay: boolean) {
      stopAll();
      stream!.classList.add("fade");
      later(0.6, () => {
        clear();
        stream!.classList.remove("fade");
        if (replay) play(0.1);
      });
    }

    function finalState() {
      clear();
      ORDER.forEach((id) => add(id, true));
      tapback("m1");
      tapback("m3");
      XFERS.forEach((id) => peel(id));
      setStep(3);
      squared = true;
    }

    // signature: tap a transfer to peel the ✅ on yourself; the third one squares the tab
    function userPeel(id: string) {
      if (!userMode) {
        userMode = true;
        stopAll();
        removeTyping();
      }
      const r = rows[id];
      if (!r) return;
      peel(id, !r.classList.contains("paid"));
      const all = XFERS.every((k) => rows[k]?.classList.contains("paid"));
      if (all && !squared) {
        setStep(3);
        square();
      }
      clearTimeout(idleT);
      idleT = window.setTimeout(() => {
        userMode = false;
        reset(true);
      }, 14000);
    }

    // fill from the top until the window is full, then the newest message stays in view and older ones fade under the header
    const ro = new ResizeObserver(() => thread.classList.toggle("full", stream.offsetHeight > thread.clientHeight + 2));
    ro.observe(stream);
    ro.observe(thread);

    if (RM) finalState();
    else play(0.25);

    return () => {
      stopAll();
      clearTimeout(idleT);
      ro.disconnect();
      stopConfetti();
      stream.replaceChildren();
    };
  }, []);

  return (
    <section className="ht-band" aria-label="An Aunt Penny group thread, replayed">
      <div ref={winRef} className="im-win ht-win">
        <div className="im-head">
          <div className="im-head-left">
            <ChatGlyph />
            iMessage
          </div>
          <div className="im-group">
            <div className="im-faces" aria-hidden="true">
              <i>A</i>
              <i>N</i>
              <i>M</i>
              <i>L</i>
              <i className="p">AP</i>
            </div>
            <div className="im-name">
              Christmas Eve <span>›</span>
            </div>
          </div>
          <ol ref={stepsRef} className="ht-steps">
            <li>Tell her</li>
            <li>Ask</li>
            <li>Pay back</li>
            <li>Square</li>
          </ol>
        </div>
        <div ref={threadRef} className="ht-thread">
          <div ref={streamRef} className="ht-stream" />
        </div>
        <canvas ref={fxRef} className="im-fx" aria-hidden="true" />
      </div>
      <p className="mt-4 text-center text-[12px] text-ink-3">
        Tap a transfer to <b className="font-medium text-ink-2">mark it paid</b>. Penny peels a tick onto it.
      </p>
    </section>
  );
}
