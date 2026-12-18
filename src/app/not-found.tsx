import Link from "next/link";
import { Footer, Nav } from "@/components/site";

export default function NotFound() {
  return (
    <>
      <Nav />
      <main className="mx-auto flex w-full max-w-[560px] flex-1 flex-col items-center justify-center px-6 py-24 text-center">
        <p className="font-mono text-[12px] text-ink-3">404</p>
        <h1 className="mt-3 text-[40px] leading-[1.05] font-medium tracking-[-0.04em] text-balance">Penny can&apos;t find that page.</h1>
        <p className="mt-4 text-[16px] leading-relaxed text-ink-2">
          If you followed a tab link, it may be missing its key: ask whoever shared it to send the whole link again.
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Link href="/try" className="btn btn-primary">
            Try Penny in the browser
          </Link>
          <Link href="/" className="btn btn-ghost">
            Home
          </Link>
        </div>
      </main>
      <Footer />
    </>
  );
}
