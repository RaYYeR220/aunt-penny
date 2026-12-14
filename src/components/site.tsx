import Link from "next/link";
import { connection } from "next/server";
import { getStore } from "@/store/pg";
import { CURRENT_VERSION } from "@/lib/versions";

export function smsHref(body: string): string | null {
  const n = process.env.LINQ_PHONE_NUMBER;
  return n ? `sms:${n}?&body=${encodeURIComponent(body)}` : null;
}

export function Nav() {
  return (
    <header className="mx-auto flex w-full max-w-[1200px] items-center justify-between px-6 py-5">
      <Link href="/" className="flex items-center gap-2.5 text-[15px] font-semibold tracking-[-0.01em]">
        <span className="grid h-7 w-7 place-items-center rounded-full bg-ink text-[13px] text-white">P</span>
        Aunt Penny
      </Link>
      <nav className="flex items-center gap-5 text-[14px] text-muted">
        <Link href="/try" className="hover:text-ink">
          Try it
        </Link>
        <Link href="/progress" className="hover:text-ink">
          Changelog <span className="font-mono text-[12px]">v{CURRENT_VERSION.version}</span>
        </Link>
      </nav>
    </header>
  );
}

export function StartButton({ label = "Text Aunt Penny", body = "START", className = "" }: { label?: string; body?: string; className?: string }) {
  const href = smsHref(body);
  if (!href) return null;
  return (
    <a href={href} className={`inline-flex items-center gap-2 rounded-full bg-ink px-5 py-3 text-[15px] font-medium text-white hover:bg-black ${className}`}>
      {label}
      <span className="font-mono text-[12px] opacity-70">{process.env.LINQ_PHONE_NUMBER}</span>
    </a>
  );
}

export async function LiveStats() {
  await connection();
  try {
    const s = await getStore().stats();
    return (
      <span className="tabular">
        {s.tabs} tab{s.tabs === 1 ? "" : "s"} · {s.people} {s.people === 1 ? "person" : "people"} on iMessage · {s.expenses} expense{s.expenses === 1 ? "" : "s"} kept
      </span>
    );
  } catch {
    return null;
  }
}

export async function ModelBadge() {
  await connection();
  try {
    const c = await getStore().lastLlmCall();
    if (!c) return null;
    return (
      <span className="font-mono text-[12px] text-muted">
        last reply: {c.model} · {c.latencyMs} ms{c.tokensPerSec ? ` · ${c.tokensPerSec} tok/s` : ""} · Nebius Token Factory
      </span>
    );
  } catch {
    return null;
  }
}

export function Footer() {
  return (
    <footer className="mx-auto mt-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-3 border-t border-line px-6 py-6 text-[13px] text-muted">
      <span>Aunt Penny keeps the tab. She never touches your money.</span>
      <span className="flex gap-4 font-mono text-[12px]">
        <a href="/api/health" className="hover:text-ink">/api/health</a>
        <a href="/api/turns" className="hover:text-ink">/api/turns</a>
        <Link href="/progress" className="hover:text-ink">/progress</Link>
      </span>
    </footer>
  );
}
