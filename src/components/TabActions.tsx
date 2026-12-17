"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

type Member = { id: string; name: string };
type Receipt = { id: string; merchant: string | null; items: { name: string; amount: string; claimants: string[] }[] } | null;
type Line = { fromId: string; to: string; amount: string };

export function TabActions({ code, k, members, receipt, plan }: { code: string; k: string; members: Member[]; receipt: Receipt; plan: Line[] }) {
  const router = useRouter();
  const storageKey = `penny-me-${code}`;
  const [me, setMe] = useState<string>("");
  const [newName, setNewName] = useState("");
  const [text, setText] = useState("");
  const [replies, setReplies] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();
  const [browser, setBrowser] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let id = localStorage.getItem("penny-browser");
    if (!id) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(18)), (x) => x.toString(16).padStart(2, "0")).join("");
      localStorage.setItem("penny-browser", id);
    }
    setBrowser(id);
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem(storageKey);
    if (saved && members.some((m) => m.id === saved)) setMe(saved);
  }, [storageKey, members]);

  async function post(body: Record<string, unknown>) {
    setBusy(true);
    try {
      const res = await fetch(`/api/tab/${code}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ k, browser, ...body }) });
      const data = await res.json();
      setError(data.ok ? "" : data.error ?? "Something went wrong.");
      startTransition(() => router.refresh());
      return data;
    } finally {
      setBusy(false);
    }
  }

  function choose(id: string) {
    setMe(id);
    localStorage.setItem(storageKey, id);
  }

  async function join() {
    const name = newName.trim();
    if (!name) return;
    const data = await post({ newName: name });
    if (data.ok) {
      choose(data.memberId);
      setNewName("");
    }
  }

  async function say(t: string) {
    if (!me || !t.trim()) return;
    const data = await post({ memberId: me, text: t.trim() });
    if (data.ok) {
      setReplies(data.replies);
      setText("");
    }
  }

  const myName = members.find((m) => m.id === me)?.name;
  const myLines = plan.filter((l) => l.fromId === me);

  return (
    <section className="mt-5 rounded-[26px] border border-line bg-win p-6 sm:p-7">
      <h2 className="text-[12px] font-medium uppercase tracking-[0.1em] text-ink-3">No iPhone? Join in here</h2>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="mr-1 text-[14px] text-ink-3">I'm</span>
        {members.map((m) => (
          <button key={m.id} onClick={() => choose(m.id)} className={`rounded-full px-3 py-1 text-[14px] font-medium transition-colors ${m.id === me ? "bg-ink text-ground" : "bg-white/[0.06] text-ink-2 hover:bg-white/[0.1] hover:text-ink"}`}>
            {m.name}
          </button>
        ))}
        <span className="flex items-center gap-1.5">
          <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="someone new" className="w-[130px] rounded-full border border-line bg-white/[0.03] px-3 py-1 text-[14px] text-ink outline-none transition-colors placeholder:text-ink-3 focus:border-accent/70" />
          <button disabled={busy || !newName.trim()} onClick={join} className="rounded-full border border-line px-3 py-1 text-[14px] transition-colors hover:border-ink/25 disabled:opacity-40">
            Add me
          </button>
        </span>
      </div>

      {error && <p className="mt-3 text-[14px] text-neg">{error}</p>}
      {me && (
        <>
          <form
            className="mt-5 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              say(text);
            }}
          >
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={`${myName}, tell Penny what you paid: “I paid 96 for pies”`}
              className="min-w-0 flex-1 rounded-full border border-line bg-white/[0.03] px-4 py-2.5 font-chat text-[15px] text-ink outline-none transition-colors placeholder:text-ink-3 focus:border-accent/70"
            />
            <button disabled={busy || !text.trim()} className="rounded-full bg-accent px-5 text-[15px] font-semibold text-white transition-colors hover:bg-accent-hi disabled:opacity-40">
              {busy ? "…" : "Tell Penny"}
            </button>
          </form>
          {replies.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {replies.map((r, i) => (
                <p key={i} className="w-fit max-w-full whitespace-pre-wrap rounded-[19px] bg-bubble px-3.5 py-2 font-chat text-[14px] text-[#f2f2f4]">
                  {r}
                </p>
              ))}
            </div>
          )}

          {myLines.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              {myLines.map((l) => (
                <button key={l.to} disabled={busy} onClick={() => say(`I paid ${l.to} back`)} className="rounded-full border border-pos/35 px-4 py-2 text-[14px] text-pos transition-colors hover:bg-pos hover:text-ground disabled:opacity-40">
                  I've sent {l.to} {l.amount} ✓
                </button>
              ))}
            </div>
          )}

          {receipt && (
            <div className="mt-6 border-t border-line-2 pt-5">
              <p className="text-[14px] font-medium">Receipt{receipt.merchant ? ` from ${receipt.merchant}` : ""}: tick what you had</p>
              <ul className="mt-3 space-y-1.5">
                {receipt.items.map((it, i) => {
                  const on = !!myName && it.claimants.includes(myName);
                  return (
                    <li key={i}>
                      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-[14px] border border-line px-3 py-2 text-[14px] transition-colors hover:bg-white/[0.03]">
                        <span className="flex items-center gap-2.5">
                          <input type="checkbox" className="accent-accent" checked={on} disabled={busy} onChange={(e) => post({ memberId: me, claim: { receiptId: receipt.id, item: i, on: e.target.checked } })} />
                          {it.name}
                        </span>
                        <span className="text-ink-3">
                          {it.amount}
                          {it.claimants.length ? ` · ${it.claimants.join(", ")}` : ""}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              <button disabled={busy} onClick={() => say("done")} className="mt-3 rounded-full border border-line px-4 py-2 text-[14px] transition-colors hover:border-ink/25 disabled:opacity-40">
                Everyone's ticked: settle the receipt
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
