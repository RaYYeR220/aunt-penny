"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { WebAction } from "@/channels/web";

type Bubble =
  | { id: string; from: string; kind: "text"; text: string; mention?: string; reaction?: string; sticker?: string }
  | { id: string; from: "Penny"; kind: "poll"; options: { id: string; text: string; voters: string[] }[]; sticker?: string }
  | { id: string; from: "Penny"; kind: "link"; url: string; reaction?: string; sticker?: string }
  | { id: string; from: string; kind: "image"; url: string; reaction?: string; sticker?: string };

const RECEIPTS = [
  { key: "wigilia", label: "Kraków dinner receipt" },
  { key: "brooklyn", label: "Brooklyn pizza receipt" },
] as const;

type Model = { model: string; latencyMs: number; tokensPerSec: number | null } | null;

const PEOPLE = ["Kasia", "Tomek", "Marta", "Olek"];
const SUGGESTIONS: Record<string, string[]> = {
  Kasia: ["I got the tree, 180", "done", "I paid Tomek back", "who owes what?"],
  Tomek: ["paid 312 for the carp and wine, everyone except Marta", "who owes what?", "my revolut is @tomek"],
  Marta: ["I paid 96 for pierogi for me and Olek", "I paid Tomek back", "who owes what?"],
  Olek: ["paid €40 for mulled wine", "I paid Kasia back", "undo"],
};
const REACTION_GLYPH: Record<string, string> = { like: "👍", love: "❤️", laugh: "😂", emphasize: "‼️", question: "❓" };

function sessionId(): string {
  const key = "penny-session";
  let id = localStorage.getItem(key);
  if (!id) {
    id = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
    localStorage.setItem(key, id);
  }
  return id;
}

function burst() {
  const colors = ["#c2362b", "#1f4d3a", "#e0b341", "#2f6df6", "#ffffff"];
  for (let i = 0; i < 90; i++) {
    const el = document.createElement("span");
    el.className = "confetti";
    el.style.left = `${Math.random() * 100}vw`;
    el.style.background = colors[i % colors.length];
    el.style.setProperty("--dx", `${(Math.random() - 0.5) * 240}px`);
    el.style.setProperty("--rot", `${Math.random() * 720 - 360}deg`);
    el.style.setProperty("--dur", `${1.6 + Math.random() * 1.6}s`);
    el.style.animationDelay = `${Math.random() * 0.3}s`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3800);
  }
}

export function GroupChat({ currency = "PLN" as "PLN" | "EUR" | "USD" | "GBP" }) {
  const [persona, setPersona] = useState(PEOPLE[0]);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [model, setModel] = useState<Model>(null);
  const [elapsed, setElapsed] = useState<number | null>(null);
  const [tab, setTab] = useState<{ code: string; secret: string } | null>(null);
  const [session, setSession] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => setSession(sessionId()), []);
  useEffect(() => bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" }), [bubbles]);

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
    localStorage.removeItem("penny-session");
    setSession(sessionId());
    setBubbles([]);
    setTab(null);
  }

  const suggestions = useMemo(() => SUGGESTIONS[persona] ?? [], [persona]);

  return (
    <div className="flex flex-col rounded-[28px] border border-line bg-card overflow-hidden shadow-[0_1px_0_rgba(0,0,0,0.02)]">
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
        <div>
          <div className="text-[15px] font-semibold">Christmas Eve 🎄</div>
          <div className="text-xs text-muted">Kasia, Tomek, Marta, Olek and Aunt Penny</div>
        </div>
        <button onClick={reset} className="text-xs text-muted hover:text-ink underline-offset-2 hover:underline">
          Start over
        </button>
      </div>

      <div className="h-[460px] overflow-y-auto px-4 py-4 space-y-2 bg-[#fbfaf8]">
        {bubbles.length === 0 && (
          <p className="text-center text-sm text-muted pt-24 px-8">
            You're in a group chat with Aunt Penny. Pick who you are below, then tell her who paid for what.
          </p>
        )}
        {bubbles.map((b, i) => {
          const mine = b.from === persona;
          const penny = b.from === "Penny";
          const showName = !mine && (i === 0 || bubbles[i - 1].from !== b.from);
          return (
            <div key={b.id} className={`rise flex flex-col ${mine ? "items-end" : "items-start"}`}>
              {showName && <span className="text-[11px] text-muted px-3 mb-0.5">{penny ? "Aunt Penny" : b.from}</span>}
              <div className="relative max-w-[82%]">
                {b.kind === "text" && (
                  <div
                    className={`whitespace-pre-wrap rounded-[20px] px-3.5 py-2 text-[15px] leading-snug ${
                      mine ? "bg-bubble-me text-white" : penny ? "bg-bubble-penny text-ink" : "bg-[#e4e2db] text-ink"
                    }`}
                  >
                    {b.mention && b.text.startsWith(b.mention) ? (
                      <>
                        <span className="font-semibold text-bubble-me">{b.mention}</span>
                        {b.text.slice(b.mention.length)}
                      </>
                    ) : (
                      b.text
                    )}
                  </div>
                )}
                {b.kind === "image" && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={b.url} alt="Receipt photo" className="w-[190px] rounded-[18px] border border-line" />
                )}
                {b.kind === "link" && (
                  <a href={b.url} target="_blank" rel="noreferrer" className="block rounded-[20px] bg-bubble-penny px-3.5 py-2.5 text-[14px] underline underline-offset-2 break-all">
                    {b.url.replace(/^https?:\/\//, "")}
                  </a>
                )}
                {b.kind === "poll" && (
                  <div className="w-[290px] rounded-[20px] bg-bubble-penny p-2.5 space-y-1.5">
                    {b.options.map((o) => {
                      const on = o.voters.includes(persona);
                      return (
                        <button
                          key={o.id}
                          onClick={() => vote(b.id, o.id)}
                          className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[14px] transition ${
                            on ? "bg-bubble-me text-white" : "bg-white hover:bg-[#f4f3ef]"
                          }`}
                        >
                          <span>{o.text}</span>
                          <span className="text-[11px] opacity-75">{o.voters.join(", ")}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                {"reaction" in b && b.reaction && (
                  <span className={`absolute -top-3 ${mine ? "-left-3" : "-right-3"} grid h-7 w-7 place-items-center rounded-full bg-white text-[13px] shadow ring-1 ring-line peel`}>
                    {REACTION_GLYPH[b.reaction] ?? "👍"}
                  </span>
                )}
                {b.sticker && <span className="absolute -right-4 -bottom-3 text-[28px] peel drop-shadow">{b.sticker}</span>}
              </div>
            </div>
          );
        })}
        {busy && (
          <div className="flex items-center gap-1 px-3 py-2 w-fit rounded-[20px] bg-bubble-penny">
            {[0, 1, 2].map((d) => (
              <span key={d} className="h-2 w-2 rounded-full bg-muted/60 animate-bounce" style={{ animationDelay: `${d * 0.15}s` }} />
            ))}
          </div>
        )}
        <div ref={bottom} />
      </div>

      <div className="border-t border-line p-3 space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted mr-1">You are</span>
          {PEOPLE.map((p) => (
            <button
              key={p}
              onClick={() => setPersona(p)}
              className={`rounded-full px-3 py-1 text-[13px] transition ${p === persona ? "bg-ink text-white" : "bg-[#efede7] hover:bg-[#e5e2da]"}`}
            >
              {p}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {RECEIPTS.map((r) => (
            <button key={r.key} disabled={busy} onClick={() => sendReceipt(r.key)} className="rounded-full border border-dashed border-ink/25 px-3 py-1 text-[13px] text-muted hover:text-ink disabled:opacity-50">
              📎 {r.label}
            </button>
          ))}
          {suggestions.map((s) => (
            <button key={s} disabled={busy} onClick={() => send(s)} className="rounded-full border border-line px-3 py-1 text-[13px] text-muted hover:text-ink hover:border-ink/30 disabled:opacity-50">
              {s}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(draft);
          }}
          className="flex gap-2"
        >
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Message as ${persona}…`}
            className="flex-1 rounded-full border border-line bg-white px-4 py-2 text-[15px] outline-none focus:border-ink/40"
          />
          <button disabled={busy || !draft.trim()} className="rounded-full bg-bubble-me px-4 text-white text-[15px] disabled:opacity-40">
            Send
          </button>
        </form>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted font-mono">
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
            <a className="underline underline-offset-2 hover:text-ink" href={`/t/${tab.code}?k=${tab.secret}`} target="_blank" rel="noreferrer">
              open this tab's page ↗
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
