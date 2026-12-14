import { connection } from "next/server";
import { getStore } from "@/store/pg";
import { linqConfigured } from "@/channels/linq";
import { TEXT_MODEL, VISION_MODEL } from "@/bot/llm";
import { CURRENT_VERSION } from "@/lib/versions";

export async function GET() {
  await connection();
  let db: "ok" | "down" = "ok";
  let stats = null;
  try {
    stats = await getStore().stats();
  } catch {
    db = "down";
  }
  return Response.json({
    ok: db === "ok",
    service: "aunt-penny",
    version: CURRENT_VERSION.version,
    channel: "linq",
    linq: linqConfigured() ? "configured" : "missing",
    number: process.env.LINQ_PHONE_NUMBER ?? null,
    db,
    models: { text: TEXT_MODEL, vision: VISION_MODEL, provider: "nebius-token-factory" },
    stats,
  });
}
