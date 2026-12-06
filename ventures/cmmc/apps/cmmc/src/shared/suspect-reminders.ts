// Which warning a suspect item's 60-day report date is in today, for the reminder email
// (src/worker/services/suspect-parts/reminders.ts). Pure, shared by the Worker and the SPA.
//
// FAR 52.246-26 (b)(2) and (b)(4), where the clause is in the shop's contract or flowed down: written
// notice and a GIDEP report within 60 days of becoming aware (REPORT_DAYS, @shared/suspect-parts).
// The register shows the date; a spreadsheet cannot remind anyone, so the app emails the admins:
//
// - stage 14: the report date is 14 days out or less (the register's "due to report in 14 days");
// - stage 3: 3 days out or less (today included);
// - OVERDUE_STAGE (0): once, from the day after the report date while it passed at most
//   OVERDUE_NOTICE_DAYS ago, so an old row typed in late does not start mailing on the first run.
//
// Only rows that still need a report step: open (no closing date), not shown authentic (a part shown
// genuine is no longer suspect), and the notice not sent, or the GIDEP report neither sent nor
// excused by a reason that it is not the shop's to make. A missed daily run still sends the stage on
// the next run, so the email is late, not lost.
import { addDays, daysBetween, isIsoDate } from "./affirmation";
import { reportBy, type SuspectFields } from "./suspect-parts";

/** Stored as 0 in `suspect_reminder_sent.stage`: the report date has passed. */
export const OVERDUE_STAGE = 0;
export const OVERDUE_NOTICE_DAYS = 30;
export const SUSPECT_REMINDER_STAGES = [14, 3, OVERDUE_STAGE] as const;
export type SuspectReminderStage = (typeof SUSPECT_REMINDER_STAGES)[number];

/** 3 within three days (today included), 14 within two weeks, 0 once passed (up to 30 days), else null. */
export function suspectReminderStage(daysLeft: number): SuspectReminderStage | null {
  if (!Number.isFinite(daysLeft)) return null;
  if (daysLeft < 0) return daysLeft >= -OVERDUE_NOTICE_DAYS ? OVERDUE_STAGE : null;
  if (daysLeft <= 3) return 3;
  if (daysLeft <= 14) return 14;
  return null;
}

const blank = (s: string) => s.trim() === "";

export type SuspectReminderRow = Pick<
  SuspectFields,
  | "ref"
  | "awareOn"
  | "item"
  | "supplier"
  | "notifiedOn"
  | "gidepOn"
  | "noGidepReason"
  | "authentic"
  | "closedOn"
> & { id: string };

export interface SuspectReminder {
  id: string;
  ref: string;
  item: string;
  supplier: string;
  /** The report date: the day aware plus 60 days. */
  reportBy: string;
  daysLeft: number;
  stage: SuspectReminderStage;
  /** What is still to send, in the register's words. */
  missing: ("notice" | "gidep")[];
}

/** What is still to send for this row, or an empty list when nothing is (or nothing need be). */
export function missingReports(r: SuspectReminderRow): ("notice" | "gidep")[] {
  if (r.closedOn || r.authentic === "yes") return [];
  const out: ("notice" | "gidep")[] = [];
  if (!r.notifiedOn) out.push("notice");
  if (!r.gidepOn && blank(r.noGidepReason)) out.push("gidep");
  return out;
}

/** Every row in a reminder stage today, soonest (or most overdue) first. Pure. */
export function dueSuspectReminders(
  rows: readonly SuspectReminderRow[],
  today: string,
): SuspectReminder[] {
  const out: SuspectReminder[] = [];
  for (const r of rows) {
    if (!isIsoDate(r.awareOn)) continue;
    const missing = missingReports(r);
    if (missing.length === 0) continue;
    const by = reportBy(r.awareOn);
    const daysLeft = daysBetween(today, by);
    const stage = suspectReminderStage(daysLeft);
    if (stage === null) continue;
    out.push({
      id: r.id,
      ref: r.ref,
      item: r.item,
      supplier: r.supplier,
      reportBy: by,
      daysLeft,
      stage,
      missing,
    });
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft || a.ref.localeCompare(b.ref));
}

/** The earliest day aware that can still be in a stage today: rows before it need not be read. */
export const oldestAwareInStage = (today: string) => addDays(today, -(60 + OVERDUE_NOTICE_DAYS));

/** GET/PUT /api/orgs/:orgId/suspect-parts/reminders: the signed-in member's own setting. */
export interface SuspectReminderSettings {
  /** On unless this member turned it off. */
  on: boolean;
  /** Only admins and owners get the email. */
  eligible: boolean;
  /** False when this deployment cannot send mail yet (no sender configured). */
  delivers: boolean;
}

/** One report date in the calendar file: the day aware plus 60 days, and how many items fall on it. */
export interface SuspectReportDate {
  due: string;
  items: number;
}

/**
 * Open suspect items' report dates, grouped by date (oldest first), for the .ics file
 * (affirmation-ics.ts): only rows with a step still to send (missingReports), the same rows the
 * email reminds about. A count only: never the part, lot, supplier or reference, so a subscribed
 * link does not list what the shop suspects or who sold it.
 */
export function suspectReportDates(rows: readonly SuspectReminderRow[]): SuspectReportDate[] {
  const byDate = new Map<string, number>();
  for (const r of rows) {
    if (!isIsoDate(r.awareOn) || missingReports(r).length === 0) continue;
    const due = reportBy(r.awareOn);
    byDate.set(due, (byDate.get(due) ?? 0) + 1);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([due, items]) => ({ due, items }));
}
