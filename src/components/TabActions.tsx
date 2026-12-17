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
    <section className="mt-10 rounded-3xl border border-line bg-card p-6">
      <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">No iPhone? Join in here</h2>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-[14px] text-muted">I'm</span>
        {members.map((m) => (
          <button key={m.id} onClick={() => choose(m.id)} className={`rounded-full px-3 py-1 text-[14px] ${m.id === me ? "bg-ink text-white" : "bg-[#efede7] hover:bg-[#e5e2da]"}`}>
            {m.name}
          </button>
        ))}
        <span className="flex items-center gap-1.5">
          <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="someone new" className="w-[130px] rounded-full border border-line px-3 py-1 text-[14px] outline-none focus:border-ink/40" />
          <button disabled={busy || !newName.trim()} onClick={join} className="rounded-full border border-line px-3 py-1 text-[14px] disabled:opacity-40">
            Add me
          </button>
        </span>
      </div>

      {error && <p className="mt-3 text-[14px] text-accent">{error}</p>}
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
              placeholder={`${myName}, tell Penny what you paid: “I paid 96 for pierogi”`}
              className="flex-1 rounded-full border border-line bg-white px-4 py-2.5 text-[15px] outline-none focus:border-ink/40"
            />
            <button disabled={busy || !text.trim()} className="rounded-full bg-ink px-5 text-[15px] text-white disabled:opacity-40">
              {busy ? "…" : "Tell Penny"}
            </button>
          </form>
          {replies.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {replies.map((r, i) => (
                <p key={i} className="w-fit max-w-full whitespace-pre-wrap rounded-[18px] bg-bubble-penny px-3.5 py-2 text-[14px]">
                  {r}
                </p>
              ))}
            </div>
          )}

          {myLines.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              {myLines.map((l) => (
                <button key={l.to} disabled={busy} onClick={() => say(`I paid ${l.to} back`)} className="rounded-full border border-pine/30 px-4 py-2 text-[14px] text-pine hover:bg-pine hover:text-white disabled:opacity-40">
                  I've sent {l.to} {l.amount} ✓
                </button>
              ))}
            </div>
          )}

          {receipt && (
            <div className="mt-6 border-t border-line pt-5">
              <p className="text-[14px] font-medium">Receipt{receipt.merchant ? ` from ${receipt.merchant}` : ""}: tick what you had</p>
              <ul className="mt-3 space-y-1.5">
                {receipt.items.map((it, i) => {
                  const on = !!myName && it.claimants.includes(myName);
                  return (
                    <li key={i}>
                      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-line px-3 py-2 text-[14px] hover:bg-[#faf9f6]">
                        <span className="flex items-center gap-2.5">
                          <input type="checkbox" checked={on} disabled={busy} onChange={(e) => post({ memberId: me, claim: { receiptId: receipt.id, item: i, on: e.target.checked } })} />
                          {it.name}
                        </span>
                        <span className="text-muted">
                          {it.amount}
                          {it.claimants.length ? ` · ${it.claimants.join(", ")}` : ""}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              <button disabled={busy} onClick={() => say("done")} className="mt-3 rounded-full border border-line px-4 py-2 text-[14px] hover:border-ink/30 disabled:opacity-40">
                Everyone's ticked: settle the receipt
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
