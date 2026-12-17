import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChatIcon, Footer, Nav, smsHref } from "@/components/site";
import { getStore } from "@/store/pg";
import { joinKey } from "@/bot/handle";

export const metadata = { title: "You're invited to a tab", robots: { index: false } };

async function JoinBody({ params, searchParams }: PageProps<"/j/[code]">) {
  const { code } = await params;
  const k = (await searchParams).k;
  const tab = await getStore().getTabByCode(code);
  if (!tab || k !== tab.secret) notFound();
  const sms = smsHref(`JOIN ${tab.code} ${joinKey(tab)}`);
  return (
    <main className="mx-auto w-full max-w-[680px] flex-1 px-[18px] pb-32 pt-[clamp(64px,16svh,180px)] text-center sm:px-8">
      <p className="font-mono text-[12px] text-ink-3">{tab.code}</p>
      <h1 className="mt-3 text-[44px] leading-[1.02] font-medium tracking-[-0.045em] text-balance sm:text-[64px]">Join “{tab.name}”</h1>
      <p className="mx-auto mt-6 max-w-[480px] text-[17px] leading-relaxed text-ink-2">
        Aunt Penny keeps this group&apos;s tab: who paid for what, and the fewest transfers that settle everyone.
      </p>
      <div className="mt-12 flex flex-col items-center gap-3">
        {sms && (
          <a href={sms} className="btn btn-primary">
            <ChatIcon />
            On iPhone: text Penny to join
          </a>
        )}
        <Link href={`/t/${tab.code}?k=${tab.secret}`} className={`btn ${sms ? "btn-ghost" : "btn-primary"}`}>
          See the tab in the browser
        </Link>
      </div>
    </main>
  );
}

export default function JoinPage(props: PageProps<"/j/[code]">) {
  return (
    <>
      <Nav />
      <Suspense fallback={<main className="mx-auto w-full max-w-[680px] flex-1 px-[18px] pt-16 text-center text-ink-3 sm:px-8">Opening…</main>}>
        <JoinBody {...props} />
      </Suspense>
      <Footer />
    </>
  );
}
