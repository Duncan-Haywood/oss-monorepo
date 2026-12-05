// The reseller tax calendar: the federal dates a reseller's year runs on, worked out by code (not typed in),
// for /reseller-tax-calendar and its .ics download.
//
// Where each rule comes from (no new outside source; each is already in this repository):
//  - Form 1040-ES due dates (April 15, June 15, September 15, January 15) moved past a weekend or a
//    Washington, DC legal holiday (IRC 7503): the app's own apps/seller-books src/shared/due-dates.ts, which
//    the quarterly estimated tax page and the app's reminder emails use. `nextBusinessDay` below is a port of
//    it, and test/tax-calendar.test.mjs checks it against that file for 2026 to 2035.
//  - Form 1099-K's recipient copy by January 31 of the next year, moved past a weekend:
//    ventures/1099-k-threshold-checker/calc.mjs (`furnishDeadline`), checked by the same test.
//  - Filing the return and paying in full by January 31 in place of the January payment (IRC 6654(h), Form
//    2210 instructions, "by January 31"): ventures/ai-bookkeeper/irsdates.mjs (`fileAndPayDeadline`).
//  - The return due April 15, an extension (Form 4868) moving the filing date to October 15 and not the
//    payment: the dates ai-bookkeeper's calendar.mjs already publishes, moved by the same IRC 7503 rule.
//  - December 31 inventory: Schedule C Part III line 41, the site's /year-end-inventory-count page.
// Federal only. A plan to work from, not tax advice.

const pad = (n) => String(n).padStart(2, "0");
const iso = (dt) => dt.toISOString().slice(0, 10);

// Washington, DC legal holidays that can land on one of these dates: Martin Luther King Jr. Day (third
// Monday of January) and Emancipation Day (April 16, observed Friday or Monday when on a weekend). Same
// rule as apps/seller-books src/shared/due-dates.ts.
function dcHoliday(dt) {
  const y = dt.getUTCFullYear();
  const m = dt.getUTCMonth() + 1;
  const d = dt.getUTCDate();
  const dow = dt.getUTCDay();
  if (m === 1) return dow === 1 && d >= 15 && d <= 21;
  if (m === 4) {
    const ed = new Date(Date.UTC(y, 3, 16)).getUTCDay();
    return d === (ed === 6 ? 15 : ed === 0 ? 17 : 16);
  }
  return false;
}

/** A date as written in the law, moved to the next day that is not a weekend or a DC legal holiday. */
export function nextBusinessDay(y, m, d) {
  const dt = new Date(Date.UTC(y, m - 1, d));
  while (dt.getUTCDay() === 0 || dt.getUTCDay() === 6 || dcHoliday(dt))
    dt.setUTCDate(dt.getUTCDate() + 1);
  return iso(dt);
}

/** The four 1040-ES dates for a tax year, the last in January of the next year. */
export const estimatedDueDates = (year) => [
  nextBusinessDay(year, 4, 15),
  nextBusinessDay(year, 6, 15),
  nextBusinessDay(year, 9, 15),
  nextBusinessDay(year + 1, 1, 15),
];

/** Form 1099-K's copy to the seller for a tax year: January 31 of the next year, past a weekend. */
export const form1099kDate = (year) => nextBusinessDay(year + 1, 1, 31);
/** File the return and pay in full by this date and the January payment is not needed (IRC 6654(h)). */
export const fileAndPayDate = (year) => nextBusinessDay(year + 1, 1, 31);
export const returnDueDate = (year) => nextBusinessDay(year + 1, 4, 15);
export const extendedDueDate = (year) => nextBusinessDay(year + 1, 10, 15);
/** The date as written before any weekend or holiday moved it, for "moved from" notes. */
const written = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

const QUARTERS = [
  "January 1 to March 31",
  "April 1 to May 31",
  "June 1 to August 31",
  "September 1 to December 31",
];
const WRITTEN_ES = [
  [0, 4, 15],
  [0, 6, 15],
  [0, 9, 15],
  [1, 1, 15],
];

/**
 * The dates a reseller plans around from the last day of `year` to the end of January two years on: the
 * close of `year` (count, last payment, 1099-K, filing) and the whole of `year + 1`. Each event:
 * { date, title, what, kind, guide, moved } where `moved` is the date as written when a weekend or
 * holiday moved it, else null.
 */
export function resellerCalendar(year) {
  const next = year + 1;
  const ev = [];
  const add = (date, writtenDate, kind, title, what, guide = null) =>
    ev.push({ date, title, what, kind, guide, moved: date === writtenDate ? null : writtenDate });
  const esFor = (y, i, after) => {
    const [dy, m, d] = WRITTEN_ES[i];
    add(
      estimatedDueDates(y)[i],
      written(y + dy, m, d),
      "estimate",
      `${y} estimated tax, payment ${i + 1} of 4`,
      `Federal estimated tax (Form 1040-ES) on profit from ${QUARTERS[i]}, ${y}.${after ? ` ${after}` : ""}`,
      "/quarterly-estimated-tax",
    );
  };
  for (const y of [year, next]) {
    add(
      written(y, 12, 31),
      written(y, 12, 31),
      "inventory",
      `Count your stock (closing inventory for ${y})`,
      `What is on hand at the close of December 31 is ${y}'s closing inventory, Schedule C Part III line 41, and ${y + 1}'s opening inventory. Count it, and mark what is missing, broken or kept for yourself.`,
      "/year-end-inventory-count",
    );
    esFor(
      y,
      3,
      `It belongs to ${y}, not ${y + 1}. Filing the ${y} return and paying in full by ${fileAndPayDate(y)} takes its place.`,
    );
    add(
      form1099kDate(y),
      written(y + 1, 1, 31),
      "form",
      `${y} Forms 1099-K due to you`,
      `Each platform that must send you a ${y} Form 1099-K sends your copy by this date. Box 1a is gross payments before fees and refunds, so check it against your own sales by month.`,
      "/1099-k",
    );
  }
  add(
    returnDueDate(year),
    written(next, 4, 15),
    "return",
    `${year} return due (Schedule C, Schedule SE)`,
    `File the ${year} return and pay what is still owed. An extension (Form 4868) asked for by this date moves the filing date to October, not the payment.`,
    "/schedule-c-worksheet",
  );
  esFor(next, 0);
  esFor(next, 1, "The shortest period: two months.");
  esFor(next, 2);
  add(
    extendedDueDate(year),
    written(next, 10, 15),
    "return",
    `${year} return due with an extension`,
    `The last day to file the ${year} return if an extension was asked for by April. Interest and penalties on tax paid after April have been running since then.`,
    "/schedule-c-worksheet",
  );
  // Window: the last day of `year` to the end of January two years on.
  const from = written(year, 12, 31);
  const to = nextBusinessDay(next + 1, 1, 31);
  return ev
    .filter((e) => e.date >= from && e.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}

/** The year the calendar page and its download are for (the close of 2026 and all of 2027). */
export const CALENDAR_YEAR = 2026;
export const ICS_FILE = `reseller-tax-calendar-${CALENDAR_YEAR + 1}.ics`;

const icsEsc = (t) =>
  String(t)
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
const compact = (d) => d.replace(/-/g, "");
const dayAfter = (d) => {
  const dt = new Date(`${d}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + 1);
  return compact(iso(dt));
};
// RFC 5545 content lines: at most 75 octets, continued on the next line after a space.
function fold(line) {
  const enc = new TextEncoder();
  const out = [];
  let cur = "";
  for (const ch of line) {
    if (enc.encode(cur + ch).length > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = ch;
    } else cur += ch;
  }
  out.push(cur);
  return out.map((x, i) => (i ? ` ${x}` : x)).join("\r\n");
}

/**
 * The events as an iCalendar file: all-day events, a stable UID per date and title (so importing an updated
 * file replaces rather than duplicates), a reminder a week before each, a fixed DTSTAMP so builds are
 * reproducible, and a link back to the guide for each date.
 */
export function toIcs(events, { name, siteUrl }) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Seller Books//Reseller tax calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${icsEsc(name)}`,
  ];
  for (const e of events) {
    const slug = e.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const url = e.guide ? `${siteUrl}${e.guide}` : siteUrl;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${compact(e.date)}-${slug}@seller-books`,
      "DTSTAMP:20261201T000000Z",
      `DTSTART;VALUE=DATE:${compact(e.date)}`,
      `DTEND;VALUE=DATE:${dayAfter(e.date)}`,
      `SUMMARY:${icsEsc(e.title)}`,
      `DESCRIPTION:${icsEsc(`${e.what}\n\nMore: ${url}\nA plan to work from, not tax advice.`)}`,
      `URL:${url}`,
      "TRANSP:TRANSPARENT",
      "BEGIN:VALARM",
      "TRIGGER:-P7D",
      "ACTION:DISPLAY",
      `DESCRIPTION:${icsEsc(`${e.title} in 7 days`)}`,
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return `${lines.map(fold).join("\r\n")}\r\n`;
}
