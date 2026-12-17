import { z } from "zod";
import { CURRENCIES, toMinor } from "@/lib/money";
import { extractJson, VISION_MODEL, type Llm } from "./llm";
import type { ReceiptReading } from "./types";

const ReceiptSchema = z.object({
  merchant: z.string().max(60).nullable().catch(null),
  currency: z.enum(CURRENCIES).nullable().catch(null),
  items: z
    .array(z.object({ name: z.string().min(1).max(60), qty: z.number().positive().max(99).catch(1), total: z.number() }))
    .max(40),
  total: z.number().positive(),
});

const PROMPT = `Read this shop or restaurant receipt. Return ONLY JSON:
{"merchant":STRING|null,"currency":"PLN"|"EUR"|"USD"|"GBP"|null,"items":[{"name":SHORT_NAME,"qty":NUMBER,"total":LINE_TOTAL}],"total":GRAND_TOTAL}
Rules: one entry per purchased line, line total includes its quantity, discounts as negative lines, skip tax summaries, card slips, change and subtotal lines. Numbers with a comma decimal (12,50) mean 12.50. Short item names a person would recognise ("Pierogi", "House red 0.5l").`;

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

/** Downloads the photo ourselves (Linq media links can expire) and hands the model a data URL. */
async function toDataUrl(imageUrl: string): Promise<string> {
  if (imageUrl.startsWith("data:")) return imageUrl;
  const res = await fetch(imageUrl, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`image ${res.status}`);
  const type = res.headers.get("content-type") ?? "image/jpeg";
  if (!type.startsWith("image/")) throw new Error("not an image");
  if (Number(res.headers.get("content-length") ?? 0) > MAX_IMAGE_BYTES) throw new Error("image too large");
  if (!res.body) throw new Error("empty image");
  // Read as a stream and stop as soon as the cap is passed, whatever the headers claimed.
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_IMAGE_BYTES) {
      await reader.cancel();
      throw new Error("image too large");
    }
    chunks.push(value);
  }
  return `data:${type};base64,${Buffer.concat(chunks).toString("base64")}`;
}

export async function readReceipt(llm: Llm, imageUrl: string): Promise<ReceiptReading> {
  const dataUrl = await toDataUrl(imageUrl);
  const { text } = await llm.complete({
    purpose: "receipt",
    model: VISION_MODEL,
    maxTokens: 1200,
    timeoutMs: 25000,
    messages: [{ role: "user", content: [{ type: "text", text: PROMPT }, { type: "image_url", image_url: { url: dataUrl } }] }],
  });
  const parsed = ReceiptSchema.parse(extractJson(text));
  return {
    merchant: parsed.merchant,
    currency: parsed.currency,
    items: parsed.items.filter((i) => i.total !== 0).map((i) => ({ name: i.qty > 1 ? `${i.name} ×${i.qty}` : i.name, minor: toMinor(i.total) })),
    totalMinor: toMinor(parsed.total),
  };
}
