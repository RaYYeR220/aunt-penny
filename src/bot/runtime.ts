import { ecbRate } from "@/lib/fx";
import { getStore } from "@/store/pg";
import { linqConfigured, linqParticipants } from "@/channels/linq";
import { NebiusLlm } from "./llm";
import { readReceipt } from "./receipt";
import type { Deps } from "./types";

export function baseUrl(): string {
  if (process.env.PUBLIC_BASE_URL) return process.env.PUBLIC_BASE_URL.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return "http://localhost:3000";
}

/** Production wiring: Neon store, Nebius models, ECB rates, Linq participants. */
export function runtimeDeps(): Deps {
  const store = getStore();
  const llm = new NebiusLlm(process.env.NEBIUS_API_KEY, (c) => store.logLlmCall(c).catch(() => undefined));
  return {
    store,
    llm,
    readReceipt: (url) => readReceipt(llm, url),
    fx: ecbRate,
    participants: linqConfigured() ? linqParticipants : undefined,
    baseUrl: baseUrl(),
    phoneNumber: process.env.LINQ_PHONE_NUMBER ?? null,
  };
}
