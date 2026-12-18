import { createHmac } from "node:crypto";

const MS_ORIGIN = "https://app.merryshipmas.com";

/**
 * Counts one person who texted Penny over iMessage on the Merry Shipmas users board.
 * Only a keyed hash of the handle leaves the server; the raw number never does. The hash key is
 * PERSON_HASH_SECRET, which never leaves this server, so the board (which holds the ingest key)
 * cannot brute-force phone numbers from the ids it receives.
 * Either key missing: nothing is sent. Any failure is swallowed: counting never blocks a reply.
 */
export async function countLinqUser(handle: string | null | undefined, fetcher: typeof fetch = fetch): Promise<boolean> {
  const key = (process.env.MS_INGEST_KEY ?? "").trim();
  const projectId = (process.env.MS_PROJECT_ID ?? "aunt-penny").trim();
  const pepper = (process.env.PERSON_HASH_SECRET ?? "").trim();
  const raw = String(handle ?? "").trim();
  if (!key || !pepper || !raw) return false;
  const digest = createHmac("sha256", pepper).update(`${projectId}:linq:${raw}`).digest("hex");
  try {
    const res = await fetcher(`${MS_ORIGIN}/api/v1/public/users`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-MS-Ingest-Key": key },
      body: JSON.stringify({ project_id: projectId, channel: "linq", hashed_person_id: `u_${digest.slice(0, 24)}` }),
      signal: AbortSignal.timeout(3000),
      redirect: "error",
    });
    if (!res.ok) console.warn("users board: HTTP", res.status);
    return res.ok;
  } catch {
    console.warn("users board: network error");
    return false;
  }
}
