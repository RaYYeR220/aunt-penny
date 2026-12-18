"use client";

import { useEffect } from "react";

/** Anything that breaks in the browser lands here, with a way back instead of a dead end. */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="mx-auto flex w-full max-w-[560px] flex-1 flex-col items-center justify-center px-6 py-24 text-center">
      <p className="font-mono text-[12px] text-ink-3">something slipped</p>
      <h1 className="mt-3 text-[40px] leading-[1.05] font-medium tracking-[-0.04em] text-balance">Penny dropped her glasses.</h1>
      <p className="mt-4 text-[16px] leading-relaxed text-ink-2">This page hit a snag. Your tab is safe; nothing you told her was lost.</p>
      <div className="mt-9 flex flex-wrap justify-center gap-3">
        <button onClick={() => retry()} className="btn btn-primary">
          Try again
        </button>
        <a href="/try" className="btn btn-ghost">
          Open the browser demo
        </a>
      </div>
    </main>
  );
}
