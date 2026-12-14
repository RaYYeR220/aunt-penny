import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Footer, Nav, smsHref } from "@/components/site";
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
    <main className="mx-auto w-full max-w-[640px] px-6 pb-24 pt-10 text-center">
      <p className="font-mono text-[12px] text-muted">{tab.code}</p>
      <h1 className="mt-2 text-[52px] leading-[1.02] font-semibold tracking-[-0.045em]">Join “{tab.name}”</h1>
      <p className="mx-auto mt-4 max-w-[460px] text-[17px] text-muted">
        Aunt Penny keeps this group's tab: who paid for what, and the fewest transfers that settle everyone.
      </p>
      <div className="mt-10 flex flex-col items-center gap-3">
        {sms && (
          <a href={sms} className="rounded-full bg-ink px-6 py-3.5 text-[16px] font-medium text-white hover:bg-black">
            On iPhone: text Penny to join
          </a>
        )}
        <Link href={`/t/${tab.code}?k=${tab.secret}`} className="rounded-full border border-line px-6 py-3.5 text-[16px] hover:border-ink/30">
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
      <Suspense fallback={<main className="mx-auto w-full max-w-[640px] px-6 pt-10 text-muted">Opening…</main>}>
        <JoinBody {...props} />
      </Suspense>
      <Footer />
    </>
  );
}
