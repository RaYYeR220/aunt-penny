import { randomBytes, randomInt, randomUUID } from "node:crypto";

const WORDS = [
  "HOLLY", "CAROL", "TINSEL", "SLEIGH", "COCOA", "FROST", "IVY", "CANDLE", "GINGER", "PINE",
  "SNOW", "STAR", "BELL", "WREATH", "FIG", "PLUM", "MINCE", "TOFFEE", "NUTMEG", "CLOVE",
  "ROBIN", "COMET", "VIXEN", "MITTEN", "SCARF", "LANTERN", "EMBER", "BIRCH", "CEDAR", "ALDER",
];

export const newId = () => randomUUID();

/** Readable tab code such as HOLLY-4821. */
export function newTabCode(): string {
  return `${WORDS[randomInt(WORDS.length)]}-${randomInt(1000, 10000)}`;
}

export const newSecret = () => randomBytes(9).toString("base64url");

/** Case- and accent-insensitive key for member names ("Kasia", "kasia ", "KASIA"). */
export function nameKey(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ł/g, "l")
    .replace(/Ł/g, "L")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/** Title-cases a short name the way people write it in chat ("kasia" -> "Kasia"). */
export function displayName(name: string): string {
  const clean = name.trim().replace(/\s+/g, " ").slice(0, 32);
  return clean
    .split(" ")
    .map((w) => (w ? w[0].toLocaleUpperCase() + w.slice(1) : w))
    .join(" ");
}
