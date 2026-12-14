import type { LlmCall } from "@/store/types";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string | Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }> };

export type LlmResult = { text: string; call: LlmCall };

export interface Llm {
  complete(opts: { purpose: string; messages: ChatMessage[]; maxTokens: number; json?: boolean; model?: string; timeoutMs?: number }): Promise<LlmResult>;
}

const BASE_URL = process.env.NEBIUS_BASE_URL ?? "https://api.tokenfactory.nebius.com/v1";
export const TEXT_MODEL = process.env.NEBIUS_TEXT_MODEL ?? "Qwen/Qwen3-30B-A3B-Instruct-2507";
export const FALLBACK_MODEL = process.env.NEBIUS_FALLBACK_MODEL ?? "zai-org/GLM-5.3-Flash";
export const VISION_MODEL = process.env.NEBIUS_VISION_MODEL ?? "nvidia/Nemotron-3.5-Super-VL";

/** Open-weight models on Nebius Token Factory through its OpenAI-compatible chat completions API. */
export class NebiusLlm implements Llm {
  constructor(
    private apiKey = process.env.NEBIUS_API_KEY ?? "",
    private onCall?: (c: LlmCall) => Promise<void> | void,
  ) {}

  async complete(opts: { purpose: string; messages: ChatMessage[]; maxTokens: number; json?: boolean; model?: string; timeoutMs?: number }): Promise<LlmResult> {
    const models = opts.model ? [opts.model] : [TEXT_MODEL, FALLBACK_MODEL];
    let lastError: unknown;
    for (const model of models) {
      const started = Date.now();
      try {
        const res = await fetch(`${BASE_URL}/chat/completions`, {
          method: "POST",
          headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model,
            messages: opts.messages,
            max_tokens: opts.maxTokens,
            temperature: 0,
            ...(opts.json ? { response_format: { type: "json_object" } } : {}),
          }),
          signal: AbortSignal.timeout(opts.timeoutMs ?? 9000),
        });
        if (!res.ok) throw new Error(`nebius ${res.status}: ${(await res.text()).slice(0, 200)}`);
        const body = (await res.json()) as { choices: { message: { content: string } }[]; usage?: { completion_tokens?: number } };
        const latencyMs = Date.now() - started;
        const completionTokens = body.usage?.completion_tokens ?? null;
        const call: LlmCall = {
          purpose: opts.purpose,
          model,
          latencyMs,
          completionTokens,
          tokensPerSec: completionTokens ? Math.round((completionTokens / (latencyMs / 1000)) * 10) / 10 : null,
          ok: true,
        };
        await this.onCall?.(call);
        return { text: body.choices[0]?.message?.content ?? "", call };
      } catch (err) {
        lastError = err;
        await this.onCall?.({ purpose: opts.purpose, model, latencyMs: Date.now() - started, completionTokens: null, tokensPerSec: null, ok: false });
      }
    }
    throw lastError instanceof Error ? lastError : new Error("llm failed");
  }
}

/** Pulls the first JSON object out of a model reply (handles ```json fences and stray prose). */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fenced ? fenced[1] : text;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("no json object in model reply");
  return JSON.parse(raw.slice(start, end + 1));
}
