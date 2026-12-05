// The deadline calendar feed: every dated thing PayApps already tracks, as all-day events a
// member subscribes to from Google Calendar, Outlook or Apple Calendar (RFC 5545 iCalendar).
// Pure: the Worker (services/payapps/calendar-feed.ts) loads the same inputs the weekly email
// reads and hands them here. Nothing new is computed: each date is the one the app already shows
// (the cash report's due dates and lien deadlines, the certificate and document expiry dates, the
// RFI, submittal, punch and close-out due dates), so the calendar never disagrees with the page.

import { isCalendarDate } from "./calendar-date";
import type { CashReport } from "./cash-report";
import type { CompanyCloseoutInput } from "./closeout";
import { type CompanyDocumentInput, documentName } from "./company-documents";
import { type CertificateInput, certificateName } from "./insurance";
import { formatCents } from "./money";
import type { CompanyPunchInput } from "./punch-list";
import type { CompanyRfiInput } from "./rfi";
import { type CompanySubmittalInput, submittalStatus } from "./submittals";

export type CalendarEventKind =
  | "payment_due"
  | "lien_deadline"
  | "bond_suit"
  | "insurance_expires"
  | "document_expires"
  | "rfi_response_due"
  | "submittal_back_due"
  | "submittal_send_by"
  | "punch_due"
  | "closeout_due";

export interface CalendarEvent {
  /** Stable across fetches, so a calendar app updates the event instead of adding a copy. */
  uid: string;
  kind: CalendarEventKind;
  /** YYYY-MM-DD: an all-day event on this date. */
  on: string;
  summary: string;
  description: string;
  /** The page in the app where it is handled (absolute URL). */
  url: string;
  /** Days before `on` a calendar app that honours alarms should remind, or null for none. */
  alarmDays: number | null;
}

export interface DeadlineCalendarInputs {
  report: CashReport;
  certificates: readonly CertificateInput[];
  documents: readonly CompanyDocumentInput[];
  rfis: readonly CompanyRfiInput[];
  submittals: readonly CompanySubmittalInput[];
  punch: readonly (CompanyPunchInput & { id: string })[];
  closeout: readonly (CompanyCloseoutInput & { id: string })[];
}

/** Events older than this many days are left out: the feed is for what is coming and just missed. */
export const CALENDAR_PAST_DAYS = 90;
/** Events further ahead than this are left out (a certificate renewing in three years is noise). */
export const CALENDAR_FUTURE_DAYS = 730;
/** Statutory deadlines remind two weeks ahead; everything else a day ahead. */
export const LEGAL_ALARM_DAYS = 14;
export const ROUTINE_ALARM_DAYS = 1;

const DAY_MS = 86_400_000;
const dayNumber = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / DAY_MS);

const jobName = (name: string, number: string | null | undefined) =>
  number ? `${name} (#${number})` : name;

/**
 * Every event for one company, sorted by date, then kind, then uid. `appUrl` has no trailing slash;
 * `uidDomain` is the host the uids are scoped to. The sample job's rows must already be left out.
 */
export function deadlineEvents(
  inputs: DeadlineCalendarInputs,
  opts: { orgId: string; appUrl: string; uidDomain: string; today: string },
): CalendarEvent[] {
  const { orgId, appUrl, uidDomain, today } = opts;
  const org = `${appUrl}/orgs/${encodeURIComponent(orgId)}`;
  const job = (projectId: string) => `${org}/projects/${encodeURIComponent(projectId)}`;
  const uid = (kind: string, id: string) => `${kind}-${id}@${uidDomain}`;
  const out: CalendarEvent[] = [];

  for (const p of inputs.report.projects) {
    const name = jobName(p.name, p.number);
    for (const o of p.outstanding) {
      if (!o.dueOn || o.awaitingOwner) continue;
      out.push({
        uid: uid("payment-due", o.payAppId),
        kind: "payment_due",
        on: o.dueOn,
        summary: `Payment due: ${name} #${o.number}, ${formatCents(o.amountCents)}`,
        description: [
          `Pay application #${o.number} to ${p.gcName}, applied ${o.applicationDate}.`,
          `Still owed: ${formatCents(o.amountCents)} of ${formatCents(o.expectedCents)}.`,
          o.dueByOuterLimit
            ? "Due by the subcontract's outer limit (pay-when-paid), not the owner's payment."
            : "Due by the job's pay terms.",
        ].join("\n"),
        url: `${job(p.id)}/pay-apps/${encodeURIComponent(o.payAppId)}`,
        alarmDays: ROUTINE_ALARM_DAYS,
      });
    }
    const d = p.lienDeadline;
    if (d) {
      out.push({
        uid: uid("lien-deadline", p.id),
        kind: "lien_deadline",
        on: d.dueOn,
        summary: `${capitalize(d.label)}: ${name}`,
        description: [
          `Last day to ${d.act} (${d.citation}), ${d.rule}.`,
          d.statutoryOn !== d.dueOn
            ? `The statute's date is ${d.statutoryOn}; this is the business day before it.`
            : null,
          d.basis === "estimated"
            ? `Estimated from your billing (counted from ${d.fromOn}): enter the last day you furnished labor or materials on the job page for the exact date.`
            : `Counted from ${d.fromOn}.`,
          "Check the date with the statute or a lawyer before you rely on it.",
        ]
          .filter((s) => s !== null)
          .join("\n"),
        url: job(p.id),
        alarmDays: LEGAL_ALARM_DAYS,
      });
      if (d.bondSuitDueOn && d.bondSuitDueOn !== d.dueOn) {
        out.push({
          uid: uid("bond-suit", p.id),
          kind: "bond_suit",
          on: d.bondSuitDueOn,
          summary: `Miller Act suit deadline: ${name}`,
          description:
            "Last day to bring suit on the payment bond, one year after your last day of work (40 U.S.C. § 3133(b)(4)).\nCheck the date with a lawyer before you rely on it.",
          url: job(p.id),
          alarmDays: LEGAL_ALARM_DAYS,
        });
      }
    }
  }

  for (const c of inputs.certificates) {
    if (c.archived) continue;
    const holders = c.holderGcs?.length ? ` Held by ${c.holderGcs.join(", ")}.` : "";
    out.push({
      uid: uid("insurance", c.id),
      kind: "insurance_expires",
      on: c.expiresOn,
      summary: `Insurance expires: ${certificateName(c)}`,
      description: `${certificateName(c)}${c.policyNumber ? `, policy ${c.policyNumber}` : ""} expires.${holders} Send the renewed certificate to the GCs before then.`,
      url: `${org}/insurance`,
      alarmDays: 30,
    });
  }

  for (const doc of inputs.documents) {
    if (doc.archived || !doc.expiresOn) continue;
    const held = doc.holderGcs?.length
      ? ` Held by ${doc.holderGcs.join(", ")}: send each the renewed copy.`
      : "";
    out.push({
      uid: uid("document", doc.id),
      kind: "document_expires",
      on: doc.expiresOn,
      summary: `Expires: ${documentName(doc)}`,
      description: `${documentName(doc)}${doc.number ? ` ${doc.number}` : ""}${doc.issuer ? `, issued by ${doc.issuer}` : ""}, expires.${held}`,
      url: `${org}/documents`,
      alarmDays: 30,
    });
  }

  for (const r of inputs.rfis) {
    if (!r.responseDueOn || r.answeredOn || !r.sentOn) continue;
    out.push({
      uid: uid("rfi", r.id),
      kind: "rfi_response_due",
      on: r.responseDueOn,
      summary: `RFI #${r.number} answer due: ${jobName(r.projectName, r.projectNumber)}`,
      description: `"${r.subject}", sent to ${r.gcName} ${r.sentOn}. The answer is due back today.`,
      url: `${job(r.projectId)}#rfis`,
      alarmDays: null,
    });
  }

  // Only the newest revision of each submittal number is open (submittals.ts, submittalStatus).
  const newest = new Map<string, number>();
  for (const s of inputs.submittals) {
    const k = `${s.projectId}:${s.number}`;
    newest.set(k, Math.max(newest.get(k) ?? -1, s.revision));
  }
  for (const s of inputs.submittals) {
    if (newest.get(`${s.projectId}:${s.number}`) !== s.revision) continue;
    const st = submittalStatus(s, today);
    const label = `Submittal ${s.specSection ? `${s.specSection}-` : ""}${s.number}${s.revision ? ` rev ${s.revision}` : ""}`;
    const where = jobName(s.projectName, s.projectNumber);
    if (st.state === "with_gc" && s.requiredBy) {
      out.push({
        uid: uid("submittal-back", s.id),
        kind: "submittal_back_due",
        on: s.requiredBy,
        summary: `${label} due back: ${where}`,
        description: `"${s.title}", sent to ${s.gcName} ${s.submittedOn}. The reviewed submittal is due back today.`,
        url: `${job(s.projectId)}/submittals`,
        alarmDays: null,
      });
    } else if (st.state === "not_submitted" && st.submitBy) {
      out.push({
        uid: uid("submittal-send", s.id),
        kind: "submittal_send_by",
        on: st.submitBy,
        summary: `Send ${label}: ${where}`,
        description: `"${s.title}": the last day to send it and still have the material on site by ${s.neededOnSite}, after the lead time and the review days.`,
        url: `${job(s.projectId)}/submittals`,
        alarmDays: 3,
      });
    }
  }

  for (const it of inputs.punch) {
    if (!it.dueOn || it.completedOn || it.acceptedOn) continue;
    out.push({
      uid: uid("punch", it.id),
      kind: "punch_due",
      on: it.dueOn,
      summary: `Punch #${it.number} due: ${jobName(it.projectName, it.projectNumber)}`,
      description: `${it.description}${it.location ? ` (${it.location})` : ""}.`,
      url: `${job(it.projectId)}#punch-list`,
      alarmDays: ROUTINE_ALARM_DAYS,
    });
  }

  for (const it of inputs.closeout) {
    if (!it.dueOn || it.sentOn || it.acceptedOn || it.waivedNote) continue;
    out.push({
      uid: uid("closeout", it.id),
      kind: "closeout_due",
      on: it.dueOn,
      summary: `Close-out due: ${it.title}, ${jobName(it.projectName, it.projectNumber)}`,
      description: `Close-out document "${it.title}" is due to the GC. Retainage is often held until close-out is in.`,
      url: `${job(it.projectId)}#closeout`,
      alarmDays: 3,
    });
  }

  // A real calendar day, not just its shape: "2027-02-31" would be written as DTSTART 20270231,
  // which strict calendar clients reject along with the rest of the feed.
  const t = dayNumber(today);
  return out
    .filter((e) => isCalendarDate(e.on))
    .filter((e) => {
      const n = dayNumber(e.on);
      return n >= t - CALENDAR_PAST_DAYS && n <= t + CALENDAR_FUTURE_DAYS;
    })
    .sort((a, b) =>
      a.on !== b.on
        ? a.on < b.on
          ? -1
          : 1
        : a.kind !== b.kind
          ? a.kind < b.kind
            ? -1
            : 1
          : a.uid < b.uid
            ? -1
            : a.uid > b.uid
              ? 1
              : 0,
    );
}

const capitalize = (s: string) => (s ? s[0]?.toUpperCase() + s.slice(1) : s);

/** RFC 5545 §3.3.11 TEXT: backslash, semicolon, comma and newlines escaped; other controls dropped. */
export function icsText(s: string): string {
  return (
    s
      // CR (\u000d) is kept here so the newline step below can turn a lone CR into a line break.
      // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what is removed
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
      .replace(/\\/g, "\\\\")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,")
      .replace(/\r\n|\r|\n/g, "\\n")
  );
}

/** RFC 5545 §3.1: lines longer than 75 octets are folded with CRLF + space, never inside a character. */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let cur = "";
  let curBytes = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    const limit = parts.length === 0 ? 75 : 74; // continuation lines start with a space
    if (curBytes + b > limit) {
      parts.push(cur);
      cur = "";
      curBytes = 0;
    }
    cur += ch;
    curBytes += b;
  }
  parts.push(cur);
  return parts.join("\r\n ");
}

const compactDay = (iso: string) => iso.replace(/-/g, "");
const nextDay = (iso: string) => new Date((dayNumber(iso) + 1) * DAY_MS).toISOString().slice(0, 10);

/** The whole feed as an iCalendar document (CRLF line ends). `stamp` is the fetch time (UTC). */
export function icsCalendar(
  events: readonly CalendarEvent[],
  opts: { name: string; stamp: Date },
): string {
  const dtstamp = `${opts.stamp.toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PayApps//Deadline calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${icsText(opts.name)}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
    "X-PUBLISHED-TTL:PT6H",
  ];
  for (const e of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${icsText(e.uid)}`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;VALUE=DATE:${compactDay(e.on)}`,
      `DTEND;VALUE=DATE:${compactDay(nextDay(e.on))}`,
      `SUMMARY:${icsText(e.summary)}`,
      `DESCRIPTION:${icsText(`${e.description}\n\n${e.url}`)}`,
      `URL:${icsText(e.url)}`,
      "TRANSP:TRANSPARENT",
      `CATEGORIES:${icsText(e.kind.replace(/_/g, " "))}`,
    );
    if (e.alarmDays !== null) {
      lines.push(
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        `DESCRIPTION:${icsText(e.summary)}`,
        `TRIGGER:-P${e.alarmDays}D`,
        "END:VALARM",
      );
    }
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}
