import Link from "next/link";
import { connection } from "next/server";
import { getStore } from "@/store/pg";
import { CURRENT_VERSION } from "@/lib/versions";

export function smsHref(body: string): string | null {
  const n = process.env.LINQ_PHONE_NUMBER;
  return n ? `sms:${n}?&body=${encodeURIComponent(body)}` : null;
}

export function Mark() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true">
      <path
        d="M11 2.5c4.97 0 9 3.36 9 7.5s-4.03 7.5-9 7.5c-.9 0-1.77-.1-2.6-.3L4 19.5l.9-3.7C3.1 14.4 2 12.3 2 10c0-4.14 4.03-7.5 9-7.5Z"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path d="m7.6 10.2 2.3 2.2 4.6-4.6" stroke="#2f6df6" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ChatIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8 1.8c3.6 0 6.5 2.4 6.5 5.4S11.6 12.6 8 12.6c-.65 0-1.28-.07-1.88-.22L2.9 14.2l.65-2.7C2.27 10.5 1.5 8.95 1.5 7.2 1.5 4.2 4.4 1.8 8 1.8Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function Nav() {
  return (
    <header className="relative z-10 w-full">
      <div className="mx-auto flex max-w-[1240px] items-center justify-between px-[18px] py-4 sm:px-8 sm:py-[22px]">
        <Link href="/" className="flex items-center gap-[9px] text-[15px] font-semibold tracking-[-0.01em]">
          <Mark />
          Aunt Penny
        </Link>
        <nav className="flex items-center gap-4 text-[13px] text-ink-2 sm:gap-[26px] sm:text-[14px]">
          <Link href="/try" className="transition-colors hover:text-ink">
            Try it
          </Link>
          <Link href="/progress" className="chip px-[13px] py-[7px] text-ink transition-colors hover:border-ink/25">
            Changelog <b className="ml-1 font-medium text-ink-2">v{CURRENT_VERSION.version}</b>
          </Link>
        </nav>
      </div>
    </header>
  );
}

/** The blue "Text Aunt Penny" pill. Renders nothing when LINQ_PHONE_NUMBER isn't set, so callers should check `smsHref` first. */
export function StartButton({ label = "Text Aunt Penny", body = "START", className = "" }: { label?: string; body?: string; className?: string }) {
  const href = smsHref(body);
  if (!href) return null;
  return (
    <a href={href} title={`Text ${process.env.LINQ_PHONE_NUMBER}`} className={`btn btn-primary ${className}`}>
      <ChatIcon />
      {label}
    </a>
  );
}

/** Runs a store read; any failure (no DATABASE_URL, DB down) renders nothing rather than breaking the page. */
async function safely<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch {
    return null;
  }
}

export async function LiveStats() {
  await connection();
  const s = await safely(() => getStore().stats());
  if (!s || s.tabs === 0) return null; // an empty counter reads worse than none
  return (
    <span className="tabular">
      {s.tabs} tab{s.tabs === 1 ? "" : "s"} · {s.people} {s.people === 1 ? "person" : "people"} on iMessage · {s.expenses} expense{s.expenses === 1 ? "" : "s"} kept
    </span>
  );
}

export async function ModelBadge() {
  await connection();
  const c = await safely(() => getStore().lastLlmCall());
  if (!c) return null;
  return (
    <span className="font-mono text-[12px] text-ink-3">
      last reply: {c.model} · {c.latencyMs} ms{c.tokensPerSec ? ` · ${c.tokensPerSec} tok/s` : ""} · Nebius Token Factory
    </span>
  );
}

export function Footer() {
  return (
    <footer className="mt-auto w-full border-t border-line-2">
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-4 px-[18px] py-8 text-[13px] text-ink-3 sm:px-8">
        <span className="flex items-center gap-2.5">
          <Mark />
          Aunt Penny keeps the tab. She never touches your money.
        </span>
        <span className="flex gap-5 font-mono text-[12px]">
          <a href="/api/health" className="transition-colors hover:text-ink">
            /api/health
          </a>
          <a href="/api/turns" className="transition-colors hover:text-ink">
            /api/turns
          </a>
          <Link href="/progress" className="transition-colors hover:text-ink">
            /progress
          </Link>
        </span>
      </div>
    </footer>
  );
}

/** Merry Shipmas visitor counter. Landing and progress pages only: any page that renders tab or invite links (which carry a secret) never loads it. */
export function VisitorCounter() {
  return <script defer src="https://app.merryshipmas.com/u.js" data-project="aunt-penny" />;
}
