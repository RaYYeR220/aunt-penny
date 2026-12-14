import { Footer, Nav } from "@/components/site";
import { VERSIONS } from "@/lib/versions";

export const metadata = { title: "Aunt Penny · changelog" };

export default function Progress() {
  return (
    <>
      <Nav />
      <main className="mx-auto w-full max-w-[820px] px-6 pb-20 pt-6">
        <h1 className="text-[48px] leading-none font-semibold tracking-[-0.045em]">Changelog</h1>
        <p className="mt-4 text-[17px] text-muted">Every version that shipped, and the feedback behind each change.</p>
        <ol className="mt-12 space-y-14">
          {VERSIONS.map((v) => (
            <li key={v.version} className="grid gap-6 sm:grid-cols-[140px_1fr]">
              <div className="font-mono text-[13px] text-muted pt-1.5">
                v{v.version}
                <br />
                {v.date}
              </div>
              <div>
                <h2 className="text-[24px] font-semibold tracking-[-0.02em]">{v.title}</h2>
                <ul className="mt-4 space-y-2 text-[15px] leading-relaxed">
                  {v.shipped.map((s) => (
                    <li key={s} className="flex gap-2.5">
                      <span className="text-accent">●</span>
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
                {v.feedback?.length ? (
                  <div className="mt-6 space-y-3">
                    {v.feedback.map((f) => (
                      <figure key={f.note} className="rounded-2xl border border-line bg-card p-4">
                        <blockquote className="text-[15px]">“{f.note}”</blockquote>
                        <figcaption className="mt-1 text-[13px] text-muted">{f.from}</figcaption>
                        <p className="mt-3 text-[14px]">
                          <span className="font-semibold">Changed:</span> {f.change}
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
