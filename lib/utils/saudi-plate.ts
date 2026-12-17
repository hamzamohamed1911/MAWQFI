/** Saudi plate Latin letters and their Arabic counterparts. */
const LATIN_TO_ARABIC_PLATE_LETTER: Record<string, string> = {
  A: "أ",
  B: "ب",
  J: "ح",
  D: "د",
  R: "ر",
  S: "س",
  X: "ص",
  T: "ط",
  E: "ع",
  G: "ق",
  K: "ك",
  L: "ل",
  Z: "م",
  N: "ن",
  H: "ه",
  U: "و",
  V: "ى",
};

const WESTERN_TO_ARABIC_DIGIT: Record<string, string> = {
  "0": "٠",
  "1": "١",
  "2": "٢",
  "3": "٣",
  "4": "٤",
  "5": "٥",
  "6": "٦",
  "7": "٧",
  "8": "٨",
  "9": "٩",
};

/** Arabic-Indic digits in the same order as the entered Western digits. */
export function toArabicPlateDigits(digits: string): string {
  return [...digits].map((char) => WESTERN_TO_ARABIC_DIGIT[char] ?? char).join("");
}

/** Arabic plate letters in the same order as the entered Latin letters. */
export function toArabicPlateLetters(letters: string): string {
  return [...letters.toUpperCase()]
    .map((char) => LATIN_TO_ARABIC_PLATE_LETTER[char] ?? "")
    .filter(Boolean)
    .join(" ");
}

const ARABIC_TO_LATIN_PLATE_LETTER: Record<string, string> = Object.fromEntries(
  Object.entries(LATIN_TO_ARABIC_PLATE_LETTER).map(([latin, arabic]) => [
    arabic,
    latin,
  ]),
);

const SAUDI_PLATE_LATIN = Object.keys(LATIN_TO_ARABIC_PLATE_LETTER).join("");

/** Saudi-style plate: 1–4 digits then 1–3 allowed letters (e.g. 1234ABJ). */
const SAUDI_PLATE_PATTERN = new RegExp(
  `^(\\d{1,4})([${SAUDI_PLATE_LATIN}]{1,3})$`,
);

/** Alef forms people type for the plate letter "أ". */
const ALEF_VARIANTS = new Set(["ا", "إ", "آ"]);

/** Keeps only plate digits (max 4), turning Arabic-Indic and Persian digits into Western ones. */
export function sanitizePlateDigits(raw: string): string {
  let digits = "";

  for (const char of raw) {
    const code = char.charCodeAt(0);

    if (code >= 0x0660 && code <= 0x0669) {
      digits += String(code - 0x0660);
    } else if (code >= 0x06f0 && code <= 0x06f9) {
      digits += String(code - 0x06f0);
    } else if (/\d/.test(char)) {
      digits += char;
    }

    if (digits.length === 4) {
      break;
    }
  }

  return digits;
}

/** Keeps only Saudi plate letters, mapping Arabic input to its Latin letter. */
export function sanitizePlateLetters(raw: string): string {
  let letters = "";

  for (const char of raw) {
    const upper = char.toUpperCase();
    const arabic = ALEF_VARIANTS.has(char) ? "أ" : char;
    const latin = LATIN_TO_ARABIC_PLATE_LETTER[upper]
      ? upper
      : ARABIC_TO_LATIN_PLATE_LETTER[arabic];

    if (!latin) {
      continue;
    }

    letters += latin;
    if (letters.length === 3) {
      break;
    }
  }

  return letters;
}

export function normalizePlateValue(plate: string): string {
  const compact = plate.trim().replace(/\s+/g, "");
  const match = compact.match(/^([\d\u0660-\u0669\u06f0-\u06f9]*)(.*)$/);
  const digits = sanitizePlateDigits(match?.[1] ?? "");
  const letters = sanitizePlateLetters(match?.[2] ?? "");
  return `${digits}${letters}`;
}

export function isValidSaudiPlate(plate: string): boolean {
  const normalized = normalizePlateValue(plate);
  return SAUDI_PLATE_PATTERN.test(normalized);
}

/** Plate types, spelled as the API's `plate_type` values. */
export const SAUDI_PLATE_TYPE_VALUES = [
  "private",
  "public_transport",
  "diplomatic",
  "temporary",
  "commercial",
] as const;

export type SaudiPlateType = (typeof SAUDI_PLATE_TYPE_VALUES)[number];

/**
 * Colors of the KSA strip per plate type, and the shape drawn under it:
 * a polygon's points (16×16 box), "" for a dot, or null for no shape.
 * The private plate keeps the plate's own colors, so it has none here.
 */
export const SAUDI_PLATE_TYPES: Record<
  SaudiPlateType,
  { stripBg: string | null; stripText: string | null; symbol: string | null }
> = {
  private: { stripBg: null, stripText: null, symbol: "" },
  public_transport: { stripBg: "#FACC15", stripText: "#111827", symbol: "8,2 14,13 2,13" },
  diplomatic: { stripBg: "#00843D", stripText: "#FFFFFF", symbol: null },
  temporary: { stripBg: "#D1D5DB", stripText: "#111827", symbol: "13,2 13,14 2,8" },
  commercial: { stripBg: "#0284C7", stripText: "#111827", symbol: "2,3 14,3 8,14" },
};

export const SAUDI_PLATE_TYPE_IDS: readonly SaudiPlateType[] =
  SAUDI_PLATE_TYPE_VALUES;
