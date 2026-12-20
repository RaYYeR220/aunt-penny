"use client";

import { randomId, safeStorage } from "@/lib/safe-storage";
import { useEffect, useMemo, useRef, useState } from "react";
import type { WebAction } from "@/channels/web";
import { THUMB_SVG, TICK_SVG, fireConfetti } from "@/components/ThreadHero";

type Bubble =
  | { id: string; from: string; kind: "text"; text: string; mention?: string; reaction?: string; sticker?: string }
  | { id: string; from: "Penny"; kind: "poll"; options: { id: string; text: string; voters: string[] }[]; sticker?: string }
  | { id: string; from: "Penny"; kind: "link"; url: string; reaction?: string; sticker?: string }
  | { id: string; from: string; kind: "image"; url: string; reaction?: string; sticker?: string };

const RECEIPTS = [
  { key: "chicago", label: "Chicago dinner receipt" },
  { key: "brooklyn", label: "Brooklyn pizza receipt" },
] as const;

type Model = { model: string; latencyMs: number; tokensPerSec: number | null } | null;

const PEOPLE = ["Ava", "Noah", "Maya", "Leo"];
const SUGGESTIONS: Record<string, string[]> = {
  Ava: ["I got the tree, 180", "done", "I paid Noah back", "who owes what?"],
  Noah: ["paid 312 for the turkey and wine, everyone except Maya", "who owes what?", "my venmo is @noah"],
  Maya: ["I paid 96 for pies for me and Leo", "I paid Noah back", "who owes what?"],
  Leo: ["paid €40 for mulled wine", "I paid Ava back", "undo"],
};
const REACTION_GLYPH: Record<string, string> = { like: "👍", love: "❤️", laugh: "😂", emphasize: "‼️", question: "❓" };

function sessionId(): string {
  const key = "penny-session";
  let id = safeStorage.get(key);
  if (!id) {
    id = randomId(10);
    safeStorage.set(key, id);
  }
  return id;
}

const initial = (name: string) => (name === "Penny" ? "AP" : name.slice(0, 1).toUpperCase());

function Tapback({ reaction, pop = true }: { reaction: string; pop?: boolean }) {
  if (reaction === "like") return <span className={`im-tb on ${pop ? "tb-pop" : ""}`} dangerouslySetInnerHTML={{ __html: THUMB_SVG }} />;
  return <span className={`im-tb on ${pop ? "tb-pop" : ""}`}>{REACTION_GLYPH[reaction] ?? "👍"}</span>;
}

function Sticker({ emoji }: { emoji: string }) {
  if (emoji === "✅") return <span className="im-sticker on sticker-pop" dangerouslySetInnerHTML={{ __html: TICK_SVG }} />;
  return <span className="im-sticker on sticker-pop">{emoji}</span>;
}

export function GroupChat({ currency = "USD" }: { currency?: "USD" | "EUR" | "GBP" }) {
  const [persona, setPersona] = useState(PEOPLE[0]);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [model, setModel] = useState<Model>(null);
  const [elapsed, setElapsed] = useState<number | null>(null);
  const [tab, setTab] = useState<{ code: string; secret: string } | null>(null);
  const [session, setSession] = useState<string | null>(null);
  const winRef = useRef<HTMLDivElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const fxRef = useRef<HTMLCanvasElement>(null);
  const stopConfetti = useRef<() => void>(() => {});

  useEffect(() => setSession(sessionId()), []);
  useEffect(() => () => stopConfetti.current(), []);
  // keep the newest message in view inside the thread, without scrolling the page
  useEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [bubbles, busy]);

  const burst = () => {
    if (!fxRef.current || !winRef.current) return;
    stopConfetti.current();
    stopConfetti.current = fireConfetti(fxRef.current, winRef.current);
  };

  const apply = (actions: WebAction[]) => {
    setBubbles((prev) => {
      let next = [...prev];
      for (const a of actions) {
        if (a.kind === "text") next.push({ id: a.id, from: "Penny", kind: "text", text: a.text, mention: a.mention });
        else if (a.kind === "poll") next.push({ id: a.id, from: "Penny", kind: "poll", options: a.options.map((o) => ({ ...o, voters: [] })) });
        else if (a.kind === "link") next.push({ id: a.id, from: "Penny", kind: "link", url: a.url });
        else if (a.kind === "react") next = next.map((b) => (b.id === a.messageId && b.kind !== "poll" ? { ...b, reaction: a.reaction } : b));
        else if (a.kind === "sticker") next = next.map((b) => (b.id === a.messageId ? { ...b, sticker: a.emoji } : b));
      }
      return next;
    });
    if (actions.some((a) => a.kind === "text" && a.effect === "confetti")) setTimeout(burst, 250);
  };

  async function call(body: Record<string, unknown>) {
    if (!session) return;
    setBusy(true);
    const started = performance.now();
    try {
      const res = await fetch("/api/brain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session, persona, currency, people: PEOPLE, ...body }),
      });
      const data = await res.json();
      if (data.ok) {
        apply(data.actions);
        if (data.model) setModel(data.model);
        if (data.tab) setTab(data.tab);
      }
    } finally {
      setElapsed(Math.round(performance.now() - started));
      setBusy(false);
    }
  }

  async function send(text: string) {
    const t = text.trim();
    if (!t || busy) return;
    const id = `u_${Date.now()}`;
    setBubbles((prev) => [...prev, { id, from: persona, kind: "text", text: t }]);
    setDraft("");
    await call({ text: t, messageId: id });
  }

  async function sendReceipt(key: (typeof RECEIPTS)[number]["key"]) {
    if (busy) return;
    const id = `u_${Date.now()}`;
    setBubbles((prev) => [...prev, { id, from: persona, kind: "image", url: `/receipts/${key}.jpg` }]);
    await call({ image: key, messageId: id });
  }

  async function vote(pollId: string, optionId: string) {
    let added = true;
    setBubbles((prev) =>
      prev.map((b) => {
        if (b.id !== pollId || b.kind !== "poll") return b;
        return {
          ...b,
          options: b.options.map((o) => {
            if (o.id !== optionId) return o;
            added = !o.voters.includes(persona);
            return { ...o, voters: added ? [...o.voters, persona] : o.voters.filter((v) => v !== persona) };
          }),
        };
      }),
    );
    await call({ vote: { pollMessageId: pollId, optionId, added } });
  }

  function reset() {
    safeStorage.remove("penny-session");
    setSession(sessionId());
    setBubbles([]);
    setTab(null);
  }

  const suggestions = useMemo(() => SUGGESTIONS[persona] ?? [], [persona]);

  return (
    <div ref={winRef} className="im-win">
      <div className="im-head gc-head">
        <div className="im-head-left">Browser demo</div>
        <div className="im-group">
          <div className="im-faces" aria-hidden="true">
            {PEOPLE.map((p) => (
              <i key={p}>{initial(p)}</i>
            ))}
            <i className="p">AP</i>
          </div>
          <div className="im-name">
            Christmas Eve <span>›</span>
          </div>
        </div>
        <button onClick={reset} className="justify-self-end text-[12px] text-ink-3 transition-colors hover:text-ink">
          Start over
        </button>
      </div>

      <div ref={threadRef} className="gc-scroll h-[460px] overflow-y-auto px-3 pb-4 pt-2 sm:px-5" aria-live="polite">
        {bubbles.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-4 px-8 text-center">
            <div className="im-faces scale-125" aria-hidden="true">
              {PEOPLE.map((p) => (
                <i key={p}>{initial(p)}</i>
              ))}
              <i className="p">AP</i>
            </div>
            <p className="max-w-[300px] text-[14px] leading-relaxed text-ink-3">
              You&apos;re in a group chat with Aunt Penny. Pick who you are below, then tell her who paid for what.
            </p>
          </div>
        )}
        {bubbles.map((b, i) => {
          const mine = b.from === persona;
          const penny = b.from === "Penny";
          const prev = bubbles[i - 1];
          const next = bubbles[i + 1];
          const first = !prev || prev.from !== b.from;
          const tail = (!next || next.from !== b.from) && !(busy && penny && !next);
          const reaction = "reaction" in b ? b.reaction : undefined;
          return (
            <div
              key={b.id}
              className={`gc-row rise${mine ? " me" : ""}${tail ? " tail" : ""}${first ? " first" : ""}${reaction ? " has-tb" : ""}${b.sticker ? " paid" : ""}`}
            >
              {!mine && <div className={`im-av${penny ? " p" : ""}`}>{initial(b.from)}</div>}
              <div className="im-col">
                {first && !mine && <div className="im-who">{penny ? "Aunt Penny" : b.from}</div>}
                <div className="relative mt-[2px]">
                  {b.kind === "text" && (
                    <div className="im-bub whitespace-pre-wrap">
                      {b.mention && b.text.startsWith(b.mention) ? (
                        <>
                          <span className="font-semibold text-[#7ea4ff]">{b.mention}</span>
                          {b.text.slice(b.mention.length)}
                        </>
                      ) : (
                        b.text
                      )}
                      {reaction && <Tapback reaction={reaction} />}
                      {b.sticker && <Sticker emoji={b.sticker} />}
                    </div>
                  )}
                  {b.kind === "image" && (
                    <div className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={b.url} alt="Receipt photo" className="w-[190px] rounded-[18px] border border-line" />
                      {reaction && <Tapback reaction={reaction} />}
                      {b.sticker && <Sticker emoji={b.sticker} />}
                    </div>
                  )}
                  {b.kind === "link" && (
                    <a href={b.url} target="_blank" rel="noreferrer" className="im-bub block break-all text-[14px] underline underline-offset-2">
                      {b.url.replace(/^https?:\/\//, "")}
                      {reaction && <Tapback reaction={reaction} />}
                      {b.sticker && <Sticker emoji={b.sticker} />}
                    </a>
                  )}
                  {b.kind === "poll" && (
                    <div
                      className="relative w-[290px] max-w-full space-y-1.5 rounded-[19px] bg-bubble p-2 font-chat"
                      title="On iPhone, Penny sends this as a native Messages poll through Linq, and votes come back to her as they're tapped."
                    >
                      <div className="flex items-baseline justify-between gap-2 px-1.5 pt-0.5 pb-0.5 text-[11px] text-ink-3">
                        <span className="font-medium tracking-wide uppercase">iMessage poll</span>
                        <span>tap what you had</span>
                      </div>
                      {b.options.map((o) => {
                        const on = o.voters.includes(persona);
                        return (
                          <button
                            key={o.id}
                            onClick={() => vote(b.id, o.id)}
                            className={`flex w-full items-center justify-between gap-2 rounded-[13px] px-3 py-2 text-left text-[14px] transition-colors ${
                              on ? "bg-accent text-white" : "bg-white/[0.06] text-[#f2f2f4] hover:bg-white/[0.1]"
                            }`}
                          >
                            <span>{o.text}</span>
                            <span className="text-[11px] opacity-75">{o.voters.join(", ")}</span>
                          </button>
                        );
                      })}
                      {b.sticker && <Sticker emoji={b.sticker} />}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        {busy && (
          <div className={`gc-row rise tail${bubbles.at(-1)?.from === "Penny" ? "" : " first"}`}>
            <div className="im-av p">AP</div>
            <div className="im-col">
              <div className="im-bub im-typing mt-[2px]" aria-label="Aunt Penny is typing">
                <i />
                <i />
                <i />
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="space-y-3 border-t border-line-2 bg-[rgb(20_20_23/0.7)] p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[12px] text-ink-3">You are</span>
          {PEOPLE.map((p) => (
            <button
              key={p}
              onClick={() => setPersona(p)}
              className={`rounded-full px-3 py-1 text-[13px] font-medium transition-colors ${
                p === persona ? "bg-ink text-ground" : "bg-white/[0.06] text-ink-2 hover:bg-white/[0.1] hover:text-ink"
              }`}
            >
              {p}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {RECEIPTS.map((r) => (
            <button
              key={r.key}
              disabled={busy}
              onClick={() => sendReceipt(r.key)}
              className="rounded-full border border-dashed border-ink/20 px-3 py-1 text-[13px] text-ink-2 transition-colors hover:border-ink/40 hover:text-ink disabled:opacity-40"
            >
              📎 {r.label}
            </button>
          ))}
          {suggestions.map((s) => (
            <button
              key={s}
              disabled={busy}
              onClick={() => send(s)}
              className="rounded-full border border-line px-3 py-1 text-left font-chat text-[13px] text-ink-2 transition-colors hover:border-ink/25 hover:text-ink disabled:opacity-40"
            >
              {s}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(draft);
          }}
          className="flex items-center gap-2"
        >
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Message as ${persona}…`}
            className="h-10 min-w-0 flex-1 rounded-full border border-line bg-white/[0.03] px-4 font-chat text-[15px] text-ink outline-none transition-colors placeholder:text-ink-3 focus:border-accent/70"
          />
          <button
            disabled={busy || !draft.trim()}
            aria-label="Send"
            className="grid h-10 w-10 flex-none place-items-center rounded-full bg-accent text-white transition-colors hover:bg-accent-hi disabled:opacity-35"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </form>
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-ink-3">
          <span>
            {model ? (
              <>
                {model.model} · {model.latencyMs} ms{model.tokensPerSec ? ` · ${model.tokensPerSec} tok/s` : ""}
                {elapsed ? ` · reply in ${(elapsed / 1000).toFixed(1)} s` : ""}
              </>
            ) : (
              "open model on Nebius Token Factory"
            )}
          </span>
          {tab && (
            <a className="underline underline-offset-2 transition-colors hover:text-ink" href={`/t/${tab.code}?k=${tab.secret}`} target="_blank" rel="noreferrer">
              open this tab&apos;s page ↗
            </a>
          )}
        </div>
      </div>
      <canvas ref={fxRef} className="im-fx" aria-hidden="true" />
    </div>
  );
}
