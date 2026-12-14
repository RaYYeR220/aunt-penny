import { createHmac, timingSafeEqual } from "node:crypto";

export const REPLAY_WINDOW_SECONDS = 300;

/**
 * Standard Webhooks verification: `webhook-signature` carries one or more `v1,<base64>` values,
 * each an HMAC-SHA256 over `${id}.${timestamp}.${rawBody}` keyed with the base64 secret after `whsec_`.
 */
export function verifyStandardWebhook(rawBody: string, headers: Headers, secret: string, nowSeconds = Math.floor(Date.now() / 1000)): boolean {
  const id = headers.get("webhook-id");
  const ts = headers.get("webhook-timestamp");
  const sig = headers.get("webhook-signature");
  if (!id || !ts || !sig || !secret) return false;
  const tsNum = Number(ts);
  if (!Number.isFinite(tsNum) || Math.abs(nowSeconds - tsNum) > REPLAY_WINDOW_SECONDS) return false;
  const key = Buffer.from(secret.startsWith("whsec_") ? secret.slice(6) : secret, "base64");
  const expected = createHmac("sha256", key).update(`${id}.${ts}.${rawBody}`).digest();
  for (const part of sig.split(" ")) {
    const [version, value] = part.split(",", 2);
    if (version !== "v1" || !value) continue;
    const given = Buffer.from(value, "base64");
    if (given.length === expected.length && timingSafeEqual(given, expected)) return true;
  }
  return false;
}

/** Stable pseudonymous id for a phone number or email: `u_` + 24 hex chars of HMAC-SHA256. */
export function personHash(handle: string, secret = process.env.PERSON_HASH_SECRET ?? ""): string {
  if (!secret) throw new Error("PERSON_HASH_SECRET is not set");
  return "u_" + createHmac("sha256", secret).update(handle.trim().toLowerCase()).digest("hex").slice(0, 24);
}

/** Country calling code of an E.164 number ("+48 600…" -> "48"); null for emails. */
export function countryCode(handle: string): string | null {
  const m = handle.match(/^\+(\d+)/);
  if (!m) return null;
  const digits = m[1];
  if (digits.startsWith("1")) return "1";
  const three = ["351", "352", "353", "356", "357", "358", "370", "371", "372", "385", "386", "420", "421"];
  for (const c of three) if (digits.startsWith(c)) return c;
  return digits.slice(0, 2);
}

/** Redacts phone numbers and emails from text shown on public pages. */
export function redact(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]")
    .replace(/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){2,7}(?:\s?[A-Z0-9]{1,4})?\b/g, "[iban]")
    .replace(/\+?\d[\d\s().-]{7,}\d/g, "[phone]")
    .replace(/\b(?:revolut\.me|paypal\.me|venmo\.com\/u|cash\.app)\/\S+/gi, "[pay link]")
    .replace(/(^|\s)@[\w.]{2,}/g, "$1[handle]");
}
