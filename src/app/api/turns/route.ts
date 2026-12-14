import { connection } from "next/server";
import { getStore } from "@/store/pg";
import { redact } from "@/channels/verify";

/** The last five turns Penny saw or sent, phones, emails and IBANs redacted. */
export async function GET() {
  await connection();
  const turns = await getStore().recentTurns(5);
  return Response.json({
    turns: turns.map((t) => ({ at: t.createdAt, channel: t.channel, from: t.direction === "in" ? "person" : "penny", text: redact(t.text) })),
  });
}
