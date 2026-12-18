import type { CSSProperties } from "react";
import { Footer, Nav, VisitorCounter } from "@/components/site";
import { VERSIONS } from "@/lib/versions";

export const metadata = { title: "Aunt Penny · changelog" };

export default function Progress() {
  return (
    <>
      <Nav />
      <VisitorCounter />
      <main className="mx-auto w-full max-w-[880px] flex-1 px-[18px] pb-32 pt-[clamp(40px,10svh,120px)] sm:px-8">
        <h1 className="rv text-[44px] leading-none font-medium tracking-[-0.045em] sm:text-[64px]">Changelog</h1>
        <p className="rv mt-5 text-[17px] text-ink-2" style={{ "--i": 1 } as CSSProperties}>
          Every version that shipped, and the feedback behind each change.
        </p>
        <ol className="mt-20 space-y-20">
          {VERSIONS.map((v) => (
            <li key={v.version} className="grid gap-6 border-t border-line pt-8 sm:grid-cols-[150px_1fr]">
              <div className="font-mono text-[13px] leading-relaxed text-ink-3">
                <span className="text-ink-2">v{v.version}</span>
                <br />
                {v.date}
              </div>
              <div>
                <h2 className="text-[26px] leading-tight font-medium tracking-[-0.03em]">{v.title}</h2>
                <ul className="mt-5 space-y-2.5 text-[15px] leading-relaxed text-ink-2">
                  {v.shipped.map((s) => (
                    <li key={s} className="flex gap-3">
                      <span className="mt-[0.6em] h-1.5 w-1.5 flex-none rounded-full bg-accent" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
                {v.feedback?.length ? (
                  <div className="mt-7 space-y-3">
                    {v.feedback.map((f) => (
                      <figure key={f.note} className="rounded-[20px] border border-line bg-win p-5">
                        <blockquote className="text-[15px]">“{f.note}”</blockquote>
                        <figcaption className="mt-1.5 text-[13px] text-ink-3">{f.from}</figcaption>
                        <p className="mt-4 text-[14px] text-ink-2">
                          <span className="font-semibold text-ink">Changed:</span> {f.change}
                        </p>
                      </figure>
                    ))}
                  </div>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      </main>
      <Footer />
    </>
  );
}
