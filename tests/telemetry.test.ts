import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { countLinqUser } from "@/channels/telemetry";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("users board counter", () => {
  it("sends nothing without a key", async () => {
    vi.stubEnv("MS_INGEST_KEY", "");
    const fetcher = vi.fn();
    expect(await countLinqUser("+14155550100", fetcher as unknown as typeof fetch)).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("sends nothing without the server-only hash secret", async () => {
    vi.stubEnv("MS_INGEST_KEY", "msk_test");
    vi.stubEnv("PERSON_HASH_SECRET", "");
    const fetcher = vi.fn();
    expect(await countLinqUser("+14155550100", fetcher as unknown as typeof fetch)).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("sends only a hash keyed by the server-only secret, never the number", async () => {
    vi.stubEnv("MS_INGEST_KEY", "msk_test");
    vi.stubEnv("PERSON_HASH_SECRET", "pepper_test");
    vi.stubEnv("MS_PROJECT_ID", "aunt-penny");
    const fetcher = vi.fn(async () => new Response("{}", { status: 200 }));
    expect(await countLinqUser("+14155550100", fetcher as unknown as typeof fetch)).toBe(true);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://app.merryshipmas.com/api/v1/public/users");
    expect(init.redirect).toBe("error");
    const body = JSON.parse(String(init.body));
    const digest = createHmac("sha256", "pepper_test").update("aunt-penny:linq:+14155550100").digest("hex");
    expect(body).toEqual({ project_id: "aunt-penny", channel: "linq", hashed_person_id: `u_${digest.slice(0, 24)}` });
    expect(String(init.body)).not.toContain("4155550100");
  });

  it("never throws when the board is down", async () => {
    vi.stubEnv("MS_INGEST_KEY", "msk_test");
    vi.stubEnv("PERSON_HASH_SECRET", "pepper_test");
    const fetcher = vi.fn(async () => { throw new TypeError("network"); });
    expect(await countLinqUser("+14155550100", fetcher as unknown as typeof fetch)).toBe(false);
  });
});
