import { Footer, Nav, StartButton } from "@/components/site";
import { GroupChat } from "@/components/GroupChat";

export const metadata = { title: "Try Aunt Penny in your browser" };

export default function TryPage() {
  return (
    <>
      <Nav />
      <main className="mx-auto grid w-full max-w-[1200px] gap-10 px-6 pb-16 pt-4 lg:grid-cols-[1fr_420px]">
        <section className="order-2 lg:order-1 max-w-[520px] space-y-5 pt-4">
          <h1 className="text-[44px] leading-[1.02] font-semibold tracking-[-0.04em]">The same Penny, in a browser group chat.</h1>
          <p className="text-[17px] text-muted leading-relaxed">
            Play all four people at once. Switch who you are, say who paid for what, then ask who owes what. Every reply comes from the live service that answers on iMessage, with a real open model reading each message.
          </p>
          <ol className="space-y-2 text-[15px]">
            <li>1. As Tomek: “paid 312 for the carp and wine, everyone except Marta”</li>
            <li>2. As Kasia: “I got the tree, 180”</li>
            <li>3. Anyone: “who owes what?”</li>
            <li>4. Pay it back one by one and watch the plan fill with ticks.</li>
          </ol>
          <div className="pt-2">
            <StartButton label="Or text her for real" />
          </div>
        </section>
        <div className="order-1 lg:order-2">
          <GroupChat />
        </div>
      </main>
      <Footer />
    </>
  );
}
