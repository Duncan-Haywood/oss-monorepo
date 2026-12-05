// Miller Act 90-day notices sent: how each went and whether it reached the prime within the 90 days.
//
// 40 U.S.C. § 3133(b)(2) (GPO text in packages/lien-waivers/sources/us-40-3133.txt): a claimant with
// a contract with one of the prime's subcontractors may sue on the payment bond "on giving written
// notice to the contractor within 90 days" of its last day, and the notice "shall be served— (A) by
// any means that provides written, third-party verification of delivery to the contractor at any
// place the contractor maintains an office or conducts business or at the contractor's residence;
// or (B) in any manner in which the United States marshal of the district in which the public
// improvement is situated by law may serve summons."
//
// How PayApps reads it (the safe side, said in the timing line):
// - The notice counts as given the day it was delivered (or served, for (B)), not the day it was
//   mailed: the statute asks for notice given within the 90 days and makes the verification of
//   delivery the proof, and it says nothing that makes mailing enough. So a mailed notice needs
//   the delivery date from the return receipt or tracking record before it counts.
// - On time means delivered on or before the notice's due date as the job page counts it
//   (src/shared/public-jobs.ts, millerDates: the 90th day, moved back past a weekend or federal
//   holiday).
// - "Another way" is recorded but flagged: only the sender can tell whether it gave written,
//   third-party verification of delivery.
//
// Once a notice is recorded as delivered on time, the job's next Miller Act date is the suit's
// (src/shared/lien-deadline.ts, `millerNoticeGivenOn`), so the cash page and the weekly email stop
// reminding about the notice. Pure functions, no I/O. Not legal advice.

import { isCalendarDate } from "./calendar-date";

export const MILLER_SERVICE_METHODS = [
  "certified-mail",
  "registered-mail",
  "courier",
  "summons-manner",
  "other",
] as const;
export type MillerServiceMethod = (typeof MILLER_SERVICE_METHODS)[number];

export const MILLER_SERVICE_METHOD_LABELS: Readonly<Record<MillerServiceMethod, string>> = {
  "certified-mail": "Certified mail with a return receipt or USPS tracking (§ 3133(b)(2)(A))",
  "registered-mail": "Registered mail (§ 3133(b)(2)(A))",
  courier: "Courier or overnight carrier that records the delivery (§ 3133(b)(2)(A))",
  "summons-manner": "Served the way a summons is served, by a process server (§ 3133(b)(2)(B))",
  other: "Another way (check it gives written third-party verification of delivery)",
};

/** Short names for a sentence ("by certified mail"). */
export const MILLER_SERVICE_METHOD_SHORT: Readonly<Record<MillerServiceMethod, string>> = {
  "certified-mail": "certified mail",
  "registered-mail": "registered mail",
  courier: "courier",
  "summons-manner": "process server",
  other: "another way",
};

export interface MillerNoticeRecord {
  method: MillerServiceMethod;
  /** The day mailed or handed to the carrier; for a process server, the day served. */
  sentOn: string;
  /** The day delivered, from the return receipt or the carrier's record; null until known. */
  deliveredOn?: string | null;
}

export interface MillerNoticeTiming {
  /** The day the notice counts as given: delivered, or served for (B). Null until known. */
  givenOn: string | null;
  /** givenOn on or before the due date; null when either is unknown. */
  onTime: boolean | null;
  /** The method is one § 3133(b)(2) names (everything but "another way"). */
  namedMethod: boolean;
  /** One line for the log and the job history. */
  text: string;
}

/** Throws a RangeError for a date that is not a calendar day, or a delivery before the sending. */
export function checkMillerRecord(r: MillerNoticeRecord): void {
  if (!isCalendarDate(r.sentOn)) throw new RangeError(`Date sent must be a date: ${r.sentOn}`);
  const d = r.deliveredOn || null;
  if (d !== null) {
    if (!isCalendarDate(d)) throw new RangeError(`Date delivered must be a date: ${d}`);
    if (d < r.sentOn) throw new RangeError("Delivered before it was sent");
  }
}

/** When one notice counts as given and whether that is within the 90 days. */
export function millerNoticeTiming(
  r: MillerNoticeRecord,
  noticeDueOn: string | null,
): MillerNoticeTiming {
  checkMillerRecord(r);
  const served = r.method === "summons-manner";
  const givenOn = served ? r.sentOn : r.deliveredOn || null;
  const due = isCalendarDate(noticeDueOn) ? noticeDueOn : null;
  const onTime = givenOn && due ? givenOn <= due : null;
  const namedMethod = r.method !== "other";
  const verb = served ? "Served" : "Delivered";
  let text: string;
  if (givenOn === null) {
    text =
      "Enter the delivery date from the return receipt or the tracking record: PayApps counts the notice as given the day it reached the prime, not the day it was mailed.";
  } else if (due === null) {
    text = `${verb} ${givenOn}. Save the last day you furnished labor or material to check it against the 90 days.`;
  } else if (onTime) {
    text = `${verb} ${givenOn}, within the 90 days (the notice was due by ${due}, § 3133(b)(2)).`;
  } else {
    text = `${verb} ${givenOn}, after the notice was due on ${due}: a late notice may not preserve the bond claim against the prime and its surety. Ask a construction attorney.`;
  }
  if (!namedMethod) {
    text +=
      " Check that the way it went gives written, third-party verification of delivery (§ 3133(b)(2)(A)); if not, send it again by certified mail or a courier.";
  }
  return { givenOn, onTime, namedMethod, text };
}

/** The earliest day a recorded notice was given on time, or null (the reminder stays on). */
export function millerNoticeGivenOn(
  records: readonly MillerNoticeRecord[],
  noticeDueOn: string | null,
): string | null {
  let best: string | null = null;
  for (const r of records) {
    let t: MillerNoticeTiming;
    try {
      t = millerNoticeTiming(r, noticeDueOn);
    } catch {
      continue;
    }
    if (t.onTime && t.namedMethod && t.givenOn && (best === null || t.givenOn < best)) {
      best = t.givenOn;
    }
  }
  return best;
}
