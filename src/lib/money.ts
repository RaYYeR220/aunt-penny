export const CURRENCIES = ["PLN", "EUR", "USD", "GBP"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const MINOR_PER_UNIT = 100;

export function isCurrency(value: unknown): value is Currency {
  return typeof value === "string" && (CURRENCIES as readonly string[]).includes(value);
}

/** Converts a major-unit amount (12.34) to integer minor units (1234), rounding half away from zero. */
export function toMinor(amount: number): number {
  if (!Number.isFinite(amount)) throw new Error("amount must be finite");
  const scaled = amount * MINOR_PER_UNIT;
  // Guard against binary noise such as 12.345 * 100 = 1234.4999999
  const nudged = scaled + Math.sign(scaled) * 1e-7;
  return Math.sign(nudged) * Math.round(Math.abs(nudged));
}

function groupThousands(int: string, sep: string): string {
  return int.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
}

/** Human formatting used in chat replies: "312 zł", "€12.50", "$7", "£3.20". */
export function formatMoney(minor: number, currency: Currency): string {
  const negative = minor < 0;
  const abs = Math.abs(Math.round(minor));
  const whole = Math.floor(abs / MINOR_PER_UNIT);
  const cents = abs % MINOR_PER_UNIT;
  const sign = negative ? "-" : "";
  if (currency === "PLN") {
    const body = groupThousands(String(whole), " ") + (cents ? "," + String(cents).padStart(2, "0") : "");
    return `${sign}${body} zł`;
  }
  const symbol = currency === "EUR" ? "€" : currency === "USD" ? "$" : "£";
  const body = groupThousands(String(whole), ",") + (cents ? "." + String(cents).padStart(2, "0") : "");
  return `${sign}${symbol}${body}`;
}

/** Converts minor units between currencies with a rate quoted as 1 `from` = rate `to`. */
export function convertMinor(minor: number, rate: number): number {
  return Math.round(minor * rate);
}
