// One-time wiring for a Linq line: list numbers, (re)create the webhook subscription, print the signing secret.
// Usage: LINQ_API_TOKEN=... node scripts/linq-setup.mjs https://your-app.example
import LinqAPIV3 from "@linqapp/sdk";

const base = (process.argv[2] ?? "").replace(/\/$/, "");
if (!process.env.LINQ_API_TOKEN || !base) {
  console.error("usage: LINQ_API_TOKEN=... node scripts/linq-setup.mjs https://your-app.example");
  process.exit(1);
}
const client = new LinqAPIV3({ apiKey: process.env.LINQ_API_TOKEN });
const target = `${base}/api/linq/webhook?version=2026-02-03`;
const events = ["message.received", "poll.vote.added", "poll.vote.removed"];

const numbers = await client.phoneNumbers.list();
console.log("numbers:", JSON.stringify(numbers).slice(0, 400));

const existing = await client.webhookSubscriptions.list();
for (const sub of existing.subscriptions ?? existing.data ?? []) {
  if (sub.target_url?.startsWith(`${base}/api/linq/webhook`)) {
    await client.webhookSubscriptions.delete(sub.id);
    console.log("removed old subscription", sub.id);
  }
}
const sub = await client.webhookSubscriptions.create({ target_url: target, subscribed_events: events });
console.log("subscription:", sub.id, sub.target_url, sub.subscribed_events.join(","));
// The secret goes to stdout once so the caller can store it; it is never written to disk here.
console.log("SIGNING_SECRET=" + sub.signing_secret);
