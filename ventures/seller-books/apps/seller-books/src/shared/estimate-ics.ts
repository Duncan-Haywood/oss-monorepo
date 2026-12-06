// The estimated-tax calendar feed (services/books/estimate-calendar.ts on the worker): the Form 1040-ES due
// dates as an iCalendar file a calendar app subscribes to, each upcoming date carrying what the Estimated
// tax page shows is still to pay by then, worked out again on every fetch. Pure text, no I/O, so the unit
// tests can read it line by line. The line rules (escaping, 75-octet folding, CRLF) follow RFC 5545, as
// the site's static calendar does (../seller-books-site/src/tax-calendar.mjs).

import { CA_ESTIMATED_TAX_DISCLAIMER, CA_SPLIT, caDueDates } from "./ca-estimated-tax";
import { estimatedDueDates } from "./due-dates";
import { longDate, paymentName } from "./estimate-reminder";
import { ESTIMATED_TAX_DISCLAIMER } from "./estimated-tax";

/** The secret token's prefix: a link pasted into a support message is recognisable and greppable. */
export const CALENDAR_TOKEN_PREFIX = "sbcal_";

/** 32 random bytes in unpadded base64url after the prefix. */
export function isCalendarToken(token: string): boolean {
  return new RegExp(`^${CALENDAR_TOKEN_PREFIX}[A-Za-z0-9_-]{43}$`).test(token);
}

/** What a due date says about the amount, as the reminder email reads it (estimate-reminders.ts). */
export type DueFigures =
  | { kind: "no-figures" }
  | { kind: "no-amount" }
  | { kind: "covered"; exempt: boolean; credited: number }
  | { kind: "amount"; stillToPay: number; target: number; credited: number };

export interface DueEvent {
  /** YYYY-MM-DD, moved off weekends and DC holidays. */
  due: string;
  /** The tax year the payment is for (the January date belongs to the year before). */
  year: number;
  /** 0..3: April, June, September, January. */
  quarter: number;
  /** The amount as of `asOf`; null for a date already past, which keeps its date and no amount. */
  figures: DueFigures | null;
  /** Whose payment: the federal 1040-ES (the default) or California's 540-ES. */
  form?: "1040-ES" | "540-ES";
}

/** Days before `today` a past date stays in the feed, so this year's earlier payments still show. */
export const FEED_PAST_DAYS = 200;
/** Days after `today` the feed reaches: always the next four due dates. */
export const FEED_AHEAD_DAYS = 380;

const DAY = 86_400_000;
const dayNum = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / DAY;

/** The due dates the feed lists on `today`: from FEED_PAST_DAYS back to FEED_AHEAD_DAYS on. */
export function feedDueDates(today: string): { due: string; year: number; quarter: number }[] {
  const y = Number(today.slice(0, 4));
  const out: { due: string; year: number; quarter: number }[] = [];
  for (const year of [y - 1, y, y + 1]) {
    estimatedDueDates(year).forEach((due, quarter) => {
      const d = dayNum(due) - dayNum(today);
      if (d >= -FEED_PAST_DAYS && d <= FEED_AHEAD_DAYS) out.push({ due, year, quarter });
    });
  }
  return out.sort((a, b) => a.due.localeCompare(b.due));
}

/**
 * The California 540-ES dates the feed lists on `today`, over the same window. The September date is left
 * out: California asks for nothing then (CA_SPLIT), so a calendar entry would only be noise.
 */
export function feedCaDueDates(today: string): { due: string; year: number; quarter: number }[] {
  const y = Number(today.slice(0, 4));
  const out: { due: string; year: number; quarter: number }[] = [];
  for (const year of [y - 1, y, y + 1]) {
    caDueDates(year).forEach((due, quarter) => {
      if (CA_SPLIT[quarter] === 0) return;
      const d = dayNum(due) - dayNum(today);
      if (d >= -FEED_PAST_DAYS && d <= FEED_AHEAD_DAYS) out.push({ due, year, quarter });
    });
  }
  return out.sort((a, b) => a.due.localeCompare(b.due));
}

const usd = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);

/** RFC 5545 TEXT escaping: backslash first, then ";", ",", and line breaks as "\\n". */
export const escapeText = (t: string) =>
  t
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
const compact = (d: string) => d.replace(/-/g, "");
const dayAfter = (d: string) =>
  compact(new Date(Date.parse(`${d}T00:00:00Z`) + DAY).toISOString().slice(0, 10));
const stamp = (now: Date) => `${now.toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`;

/** RFC 5545 content lines: at most 75 octets, continued on the next line after a space. */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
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

/** The event's title: the amount when there is one, so it reads at a glance in a month view. */
export function eventTitle(e: DueEvent): string {
  const f = e.figures;
  const what = e.form === "540-ES" ? "California estimated tax" : "Estimated tax";
  if (f?.kind === "amount") return `${what}: ${usd(f.stillToPay)} due`;
  if (f?.kind === "covered") return `${what}: covered so far`;
  return `${what} payment due`;
}

/** A 540-ES date's description: California's own payment, from the California figures saved for the year. */
function caEventDescription(e: DueEvent, asOf: string, pageUrl: string): string {
  const lead = `The ${ORDINAL_CA[e.quarter] ?? ""} ${e.year} California estimated payment (Form 540-ES) is due ${longDate(e.due)}.`;
  const f = e.figures;
  const body =
    f === null
      ? "This date has passed. The Estimated tax page shows what was paid toward it."
      : f.kind === "amount"
        ? `From the books and the California figures saved for ${e.year} on ${longDate(asOf)}: about ${usd(f.stillToPay)} still to pay to the Franchise Tax Board by this date (${usd(f.target)} to have paid by then, less ${usd(f.credited)} of 540-ES payments sent). The amount is worked out again each time your calendar refreshes.`
        : f.kind === "covered"
          ? f.exempt
            ? `On ${longDate(asOf)} the year's California tax after withholding is under the line where California asks for estimated payments, on the figures saved for ${e.year}.`
            : `On ${longDate(asOf)} your 540-ES payments (${usd(f.credited)}) cover this date on the California figures saved for ${e.year}.`
          : `The federal figures saved for ${e.year} are not enough to project the year's income yet, so this date has no amount. Open the Estimated tax page to check them.`;
  return [lead, body, `Estimated tax page: ${pageUrl}`, CA_ESTIMATED_TAX_DISCLAIMER].join("\n\n");
}

/** California's installments by their place in the year (the September one asks for nothing). */
const ORDINAL_CA = ["first", "second", "third", "last"];

/** The event's description: what the figure is, as of when, and where to check it. */
export function eventDescription(e: DueEvent, asOf: string, pageUrl: string): string {
  if (e.form === "540-ES") return caEventDescription(e, asOf, pageUrl);
  const name = paymentName(e);
  const lead = `${name[0]?.toUpperCase() ?? ""}${name.slice(1)} (Form 1040-ES) is due ${longDate(e.due)}.`;
  const f = e.figures;
  const body =
    f === null
      ? "This date has passed. The Estimated tax page shows what was paid toward it."
      : f.kind === "amount"
        ? `From the books and the figures saved for ${e.year} on ${longDate(asOf)}: about ${usd(f.stillToPay)} still to pay by this date (${usd(f.target)} to have paid by then, less ${usd(f.credited)} paid or withheld). The amount is worked out again each time your calendar refreshes; import new sales first.`
        : f.kind === "covered"
          ? f.exempt
            ? `On ${longDate(asOf)} the year's tax after withholding is under $1,000, so no estimated payment is needed on the figures saved for ${e.year}.`
            : `On ${longDate(asOf)} your payments and withholding (${usd(f.credited)}) cover this date on the figures saved for ${e.year}.`
          : f.kind === "no-amount"
            ? `The figures saved for ${e.year} are not enough to work out an amount yet (usually last year's total tax is missing). Open the Estimated tax page to check them.`
            : `No figures are saved for ${e.year} on the Estimated tax page, so this date has no amount yet.`;
  return [
    lead,
    body,
    "A state estimated payment, if your state asks for one, is not in this figure.",
    `Estimated tax page: ${pageUrl}`,
    ESTIMATED_TAX_DISCLAIMER,
  ].join("\n\n");
}

export interface CalendarInput {
  orgId: string;
  orgName: string;
  events: DueEvent[];
  /** The fetch time: DTSTAMP, and the date the amounts are "as of". */
  now: Date;
  /** The app's Estimated tax page for this shop. */
  pageUrl: string;
}

/**
 * The calendar file. Each due date has a UID fixed by the shop and the date, so a refresh replaces the
 * event (with its new amount) instead of adding one; upcoming dates carry a reminder a week before.
 * Times are all-day dates: the due date is a date, not an instant, in every US time zone.
 */
export function renderEstimateCalendar(input: CalendarInput): string {
  const asOf = input.now.toISOString().slice(0, 10);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Seller Books//Estimated tax//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(`Estimated tax: ${input.orgName}`)}`,
    // Calendar apps that honour it refresh twice a day; Google Calendar sets its own pace.
    "REFRESH-INTERVAL;VALUE=DURATION:PT12H",
    "X-PUBLISHED-TTL:PT12H",
  ];
  for (const e of input.events) {
    const title = eventTitle(e);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.form === "540-ES" ? "ca-" : ""}estimated-tax-${e.year}-q${e.quarter + 1}-${input.orgId}@seller-books`,
      `DTSTAMP:${stamp(input.now)}`,
      `DTSTART;VALUE=DATE:${compact(e.due)}`,
      `DTEND;VALUE=DATE:${dayAfter(e.due)}`,
      `SUMMARY:${escapeText(title)}`,
      `DESCRIPTION:${escapeText(eventDescription(e, asOf, input.pageUrl))}`,
      `URL:${input.pageUrl}`,
      "TRANSP:TRANSPARENT",
    );
    if (e.figures !== null) {
      lines.push(
        "BEGIN:VALARM",
        "TRIGGER:-P7D",
        "ACTION:DISPLAY",
        `DESCRIPTION:${escapeText(`${title}: ${longDate(e.due)}, in 7 days`)}`,
        "END:VALARM",
      );
    }
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}

/** What the Estimated tax page shows about the member's link; `url` only in the answer that makes it. */
export interface CalendarFeedStatus {
  on: boolean;
  createdAt: string | null;
  lastFetchedAt: string | null;
  url: string | null;
}
