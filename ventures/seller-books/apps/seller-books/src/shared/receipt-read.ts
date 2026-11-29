// What a purchase receipt says, read from its text (2026-11-29): the total paid, the date and the store, so
// a photo of a thrift-store, yard-sale or wholesale receipt can fill in the "Add a lot" form. The text comes
// from OCR in the browser (client/lib/ocr.ts); this file only reads it, so it runs and is tested in Node.
//
// A heuristic, not a reading the books rely on: every value it returns comes with the line it was read
// from, the form shows both, and the seller checks them before the lot is saved. It reads US receipts
// (amounts written 12.34, dates month first); an amount it cannot place is left blank, never guessed
// into the form silently.

export interface ReadValue<T> {
  value: T;
  /** The receipt line the value was read from, as the OCR gave it. */
  line: string;
}

export interface ReceiptReading {
  /** The total paid, in cents. */
  total: (ReadValue<number> & { basis: TotalBasis }) | null;
  /** YYYY-MM-DD. */
  date: ReadValue<string> | null;
  store: ReadValue<string> | null;
}

/**
 * How the total was found, best first: a line labelled as the total, a card or check payment line (what was
 * charged), or, with neither, the largest amount on the receipt (shown as a guess to check).
 */
export type TotalBasis = "total" | "payment" | "largest";

// An amount: 12.34, 1,234.56 or $ 12.34. Not part of a date (11.28.26) or a longer number.
const AMOUNT =
  /(?<![\d./-])(-?)\$?\s?(\d{1,3}(?:,\d{3})+|\d{1,6})\s?[.,]\s?(\d{2})(?!\d|%|[./-]\d)/g;

// OCR misreads inside an amount: O for 0, l or I for 1, and S for a leading $. Only whole tokens shaped
// like an amount are touched, so words like "SOLD" and "TOTAL" stay as they are.
function fixDigits(line: string): string {
  return line.replace(/(?<=^|\s)[S$]?[\dOoIl]{1,6}[.,][\dOoIl]{2}-?(?=\s|$)/g, (m) =>
    /\d/.test(m) ? m.replace(/^S/, "$").replace(/[Oo]/g, "0").replace(/[Il]/g, "1") : m,
  );
}

/** The amounts on one line, in cents, left to right. Negative for a refund or discount line. */
export function amountsOn(line: string): number[] {
  const out: number[] = [];
  const text = fixDigits(line);
  for (const m of text.matchAll(AMOUNT)) {
    const whole = Number((m[2] ?? "").replace(/,/g, ""));
    const cents = whole * 100 + Number(m[3]);
    if (!Number.isSafeInteger(cents)) continue;
    // "12.50-" is how many tills print a discount.
    const after = text.slice((m.index ?? 0) + m[0].length);
    const negative = m[1] === "-" || /^-/.test(after);
    out.push(negative ? -cents : cents);
  }
  return out;
}

// A total line, best first. "Subtotal", "total savings", "total items", "total tax" and "total discount" are
// not what was paid. OCR often reads TOTAL as T0TAL or TOTAI.
const TOTAL_WORD = "T[O0]TA[LI1]";
const NOT_TOTAL = new RegExp(
  String.raw`SUB\s*-?\s*${TOTAL_WORD}|${TOTAL_WORD}\s*(?:SAV|ITEM|QTY|TAX|DISC|UNITS|PIECES|POINTS|COUPON|NUMBER|#)|(?:YOU\s+SAVED|SAVINGS|TAX\s+${TOTAL_WORD}|${TOTAL_WORD}\s+BEFORE)`,
  "i",
);
const TOTAL_LABELS: [RegExp, number][] = [
  [new RegExp(String.raw`\b(?:GRAND|ORDER|INVOICE|PURCHASE|SALE)\s+${TOTAL_WORD}\b`, "i"), 4],
  [/\b(?:AMOUNT|BALANCE|TOTAL)\s+DUE\b|\bAMOUNT\s+PAID\b|\bTOTAL\s+PAID\b/i, 3],
  [new RegExp(String.raw`\b${TOTAL_WORD}\b`, "i"), 2],
];
// What the card or check was charged. Cash is left out: what a buyer hands over can be more than the total.
const PAYMENT =
  /\b(?:VISA|MASTERCARD|MASTER\s?CARD|MC|AMEX|AMERICAN\s+EXPRESS|DISCOVER|DEBIT|CREDIT|CHECK|CHEQUE|PAYPAL|APPLE\s?PAY|GOOGLE\s?PAY|CARD|CHARGED?)\b/i;
const CHANGE = /\b(?:CHANGE|CHANGE\s+DUE|CASH\s+BACK)\b/i;

function readTotal(lines: string[]): ReceiptReading["total"] {
  let best: { cents: number; line: string; rank: number; at: number } | null = null;
  lines.forEach((line, at) => {
    if (NOT_TOTAL.test(line)) return;
    for (const [re, rank] of TOTAL_LABELS) {
      if (!re.test(line)) continue;
      // The amount on the label's line, or, when the till prints it on the line below, that one.
      const own = amountsOn(line).filter((c) => c > 0);
      const next = lines[at + 1] ?? "";
      const below = own.length === 0 && !/[A-Za-z]{3}/.test(next) ? amountsOn(next) : [];
      const cents = own.at(-1) ?? below.filter((c) => c > 0).at(-1);
      if (cents == null) return;
      // A higher label wins; among equal labels the last one does (a receipt reprints the total at the
      // foot after the tender lines; the first "TOTAL" can be a running one).
      if (!best || rank > best.rank || (rank === best.rank && at > best.at))
        best = { cents, line: line.trim(), rank, at };
      return;
    }
  });
  if (best) {
    const b = best as { cents: number; line: string };
    return { value: b.cents, line: b.line, basis: "total" };
  }
  for (let at = lines.length - 1; at >= 0; at--) {
    const line = lines[at] ?? "";
    if (!PAYMENT.test(line) || CHANGE.test(line)) continue;
    const cents = amountsOn(line)
      .filter((c) => c > 0)
      .at(-1);
    if (cents != null) return { value: cents, line: line.trim(), basis: "payment" };
  }
  let largest: { cents: number; line: string } | null = null;
  for (const line of lines) {
    if (CHANGE.test(line) || /\bCASH\b|\bTEND/i.test(line)) continue;
    for (const c of amountsOn(line))
      if (c > 0 && (!largest || c > largest.cents)) largest = { cents: c, line: line.trim() };
  }
  return largest ? { value: largest.cents, line: largest.line, basis: "largest" } : null;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_WORD = String.raw`(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?`;

function iso(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
  return t.toISOString().slice(0, 10);
}

const fullYear = (y: number) => (y < 100 ? 2000 + y : y);

/** The dates written on one line, YYYY-MM-DD, in the order they appear. US order: month first. */
export function datesOn(line: string): string[] {
  const out: { at: number; date: string }[] = [];
  const push = (at: number, date: string | null) => {
    if (date) out.push({ at, date });
  };
  const text = line.replace(/(?<=\d)[Oo](?=\d)|(?<=[/-])[Oo](?=\d)/g, "0");
  for (const m of text.matchAll(/(?<!\d)(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/g))
    push(m.index ?? 0, iso(Number(m[1]), Number(m[2]), Number(m[3])));
  for (const m of text.matchAll(/(?<![\d/.-])(\d{1,2})([-/.])(\d{1,2})\2(\d{4}|\d{2})(?![\d/.-])/g))
    push(m.index ?? 0, iso(fullYear(Number(m[4])), Number(m[1]), Number(m[3])));
  for (const m of text.matchAll(
    new RegExp(String.raw`\b${MONTH_WORD}\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b`, "gi"),
  ))
    push(
      m.index ?? 0,
      iso(Number(m[3]), MONTHS.indexOf((m[1] ?? "").slice(0, 3).toLowerCase()) + 1, Number(m[2])),
    );
  for (const m of text.matchAll(
    new RegExp(String.raw`\b(\d{1,2})[\s-]+${MONTH_WORD}[\s-,]+(\d{4})\b`, "gi"),
  ))
    push(
      m.index ?? 0,
      iso(Number(m[3]), MONTHS.indexOf((m[2] ?? "").slice(0, 3).toLowerCase()) + 1, Number(m[1])),
    );
  return out.sort((a, b) => a.at - b.at).map((d) => d.date);
}

const DAY_MS = 86_400_000;

function readDate(lines: string[], today: string): ReceiptReading["date"] {
  const now = Date.parse(`${today}T00:00:00Z`);
  for (const line of lines) {
    // A return-by or expiry date is not the day of the purchase.
    if (/\b(?:RETURN|EXP|EXPIRES?|VALID|BEFORE|UNTIL|BY)\b/i.test(line)) continue;
    for (const d of datesOn(line)) {
      const t = Date.parse(`${d}T00:00:00Z`);
      // Not in the future (a day's grace for time zones) and not more than ten years back.
      if (t <= now + DAY_MS && t >= now - 3653 * DAY_MS) return { value: d, line: line.trim() };
    }
  }
  return null;
}

// Lines that are not a store's name: addresses, phone numbers, web and till details, greetings.
const NOT_STORE =
  /\d{3}[-.\s)]+\d{3}[-.\s]+\d{4}|www\.|https?:|\.com\b|@|\b(?:receipt|invoice|order|store\s*#|register|reg\b|trans|cashier|terminal|tel|phone|fax|welcome|thank|customer|copy|date|time|street|st\.|ave\b|avenue|road|rd\.|blvd|suite|hwy)\b/i;

function readStore(lines: string[]): ReceiptReading["store"] {
  for (const line of lines.slice(0, 6)) {
    const t = line.trim().replace(/\s{2,}/g, " ");
    if (NOT_STORE.test(t) || datesOn(t).length || amountsOn(t).length) continue;
    const letters = t.match(/\p{L}/gu)?.length ?? 0;
    // Mostly letters, at least three of them, and not a lone OCR smudge.
    if (letters < 3 || letters < t.replace(/\s/g, "").length * 0.6) continue;
    const name = t.replace(/^[^\p{L}\d]+|[^\p{L}\d.)'&]+$/gu, "").slice(0, 80);
    if (name.length >= 3) return { value: name, line: line.trim() };
  }
  return null;
}

/** The total, date and store read off a receipt's text. `today` (YYYY-MM-DD) bounds the date. */
export function readReceipt(text: string, today: string): ReceiptReading {
  const lines = String(text ?? "")
    .split(/\r?\n/)
    .map((l) => l.replace(/\t/g, " "))
    .filter((l) => l.trim() !== "");
  return { total: readTotal(lines), date: readDate(lines, today), store: readStore(lines) };
}

/** Cents as the form's dollar field takes them: 4250 -> "42.50". */
export const centsToField = (cents: number) => (cents / 100).toFixed(2);
