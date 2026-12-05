import { FL_NOTICE_DAYS, FL_NOTICE_MAIL_DAYS, flNoticeDates } from "./fl-notice.ts";
import { isIsoDate } from "./validate.ts";

/**
 * Florida's Notice to Owner, part 2: who a notice went to, how, and whether it was served in time.
 * Every rule is the statute's own words, from the Florida Senate's 2026 text in
 * sources/fl-713-06.txt (checked by test/fl-service.test.ts):
 *
 * - § 713.06(2)(a): served "not later than 45 days after commencing" to furnish; the owner, plus a
 *   copy on the contractor from "A sub-subcontractor or a materialman to a subcontractor", and on
 *   the subcontractor from a materialman to a sub-subcontractor who knows its name and address.
 * - § 713.06(2)(b): a copy to the person the notice of commencement designates; failing to serve it
 *   "does not invalidate an otherwise valid lien".
 * - § 713.06(2)(d): a notice served on a lender goes to the persons and address the notice of
 *   commencement designates.
 * - § 713.18(1): hand delivery; common carrier delivery service or registered, Global Express
 *   Guaranteed, or certified mail "with evidence of delivery"; or posting on the site if neither
 *   "cannot be accomplished".
 * - § 713.18(2): a notice to owner mailed by registered, Global Express Guaranteed, or certified mail
 *   "within 40 days after the date the lienor first furnishes" is served "as of the date of mailing",
 *   if the lienor keeps the mail log or the USPS tracking records (c)1-2 describe.
 *
 * - § 713.18(3)(a): a document "is effective on the date of mailing or shipping" if it was sent to
 *   the last address the notice of commencement (or an amendment) shows, failing one the building
 *   permit application, or "the last known address of the person to be served", and it came back
 *   "refused", "unclaimed" or "moved, not forwardable", or was otherwise not delivered through no
 *   fault of the one serving it. Only a mailed or carried notice comes back,
 *   so a hand delivery or a posting refuses it, and a returned notice has no delivery date. Where
 *   § 713.18(2) already makes it served on mailing, that basis stands (the date is the same).
 *
 * Otherwise a mailed or carried notice is served when it is delivered, so the record takes the
 * delivery date from the evidence of delivery. Not encoded: whether a returned notice really went to
 * the address (3)(a)1 names (PayApps does not hold the notice of commencement, so the text states it
 * as the condition), the "before the date of the owner’s disbursement of the final payment" limit,
 * which PayApps cannot see, and any move of a date off a weekend or holiday (the sections read say
 * nothing about one, so the earlier date stands).
 */

export const FL_SERVICE_METHODS = [
  "certified-mail",
  "registered-mail",
  "global-express-guaranteed",
  "hand-delivery",
  "common-carrier",
  "posting",
] as const;
export type FlServiceMethod = (typeof FL_SERVICE_METHODS)[number];

export const FL_SERVICE_METHOD_LABELS: Readonly<Record<FlServiceMethod, string>> = {
  "certified-mail": "Certified mail",
  "registered-mail": "Registered mail",
  "global-express-guaranteed": "Global Express Guaranteed",
  "hand-delivery": "Hand delivery",
  "common-carrier": "Common carrier delivery service",
  posting: "Posted on the site (only if delivery and mail cannot be accomplished)",
};

/** The three mail services § 713.18(2)(a) names for service as of the date of mailing. */
export const FL_MAIL_ON_MAILING: readonly FlServiceMethod[] = [
  "certified-mail",
  "registered-mail",
  "global-express-guaranteed",
];

/** How a mailed or carried notice came back undelivered, in § 713.18(3)(a)2.'s words. */
export const FL_RETURN_REASONS = [
  "refused",
  "moved-not-forwardable",
  "unclaimed",
  "not-deliverable",
] as const;
export type FlReturnReason = (typeof FL_RETURN_REASONS)[number];

export const FL_RETURN_REASON_LABELS: Readonly<Record<FlReturnReason, string>> = {
  refused: "Refused",
  "moved-not-forwardable": "Moved, not forwardable",
  unclaimed: "Unclaimed",
  "not-deliverable": "Otherwise not delivered or deliverable, through no fault of yours",
};

/** Who § 713.06(2)(a), (b) and (d) say gets the notice or a copy. */
export const FL_NOTICE_RECIPIENTS = [
  "owner",
  "contractor",
  "subcontractor",
  "designee",
  "lender",
] as const;
export type FlNoticeRecipient = (typeof FL_NOTICE_RECIPIENTS)[number];

export const FL_NOTICE_RECIPIENT_LABELS: Readonly<Record<FlNoticeRecipient, string>> = {
  owner: "Owner",
  contractor: "Contractor (copy)",
  subcontractor: "Subcontractor (copy, from a supplier to a sub-subcontractor)",
  designee: "Person designated in the notice of commencement (copy)",
  lender: "Lender (as the notice of commencement designates)",
};

/**
 * The recipient the reminder waits on when the job does not say who the company contracted with.
 * The owner always (§ 713.06(2)(a)); the contractor's copy is owed only by a sub-subcontractor or a
 * supplier to a subcontractor, so without the tier the reminder names that copy rather than hold
 * itself open for one a direct sub does not owe.
 */
export const FL_REMINDER_RECIPIENTS: readonly FlNoticeRecipient[] = ["owner"];

/**
 * Who the company contracted with on a Florida job, which decides who gets the notice or a copy
 * under § 713.06(2)(a): "contractor" (a subcontractor or a supplier hired by the contractor: the
 * owner only), "subcontractor" (a sub-subcontractor or a materialman to a subcontractor: a copy on
 * the contractor too), "sub-subcontractor" (a materialman to a sub-subcontractor: a copy on the
 * contractor, and the notice on the subcontractor if the materialman knows its name and address).
 */
export const FL_TIERS = ["contractor", "subcontractor", "sub-subcontractor"] as const;
export type FlTier = (typeof FL_TIERS)[number];

export const FL_TIER_LABELS: Readonly<Record<FlTier, string>> = {
  contractor: "The contractor (you are a subcontractor, or a supplier to the contractor)",
  subcontractor: "A subcontractor (you are a sub-subcontractor, or a supplier to a subcontractor)",
  "sub-subcontractor": "A sub-subcontractor (you supply materials to a sub-subcontractor)",
};

/**
 * The recipients the reminder waits on for a tier (§ 713.06(2)(a)): the owner always; the
 * contractor's copy from the second tier down, a "prerequisite to perfecting a lien". The
 * subcontractor's copy from a supplier to a sub-subcontractor is owed only "if the materialman knows
 * the name and address of the subcontractor", which PayApps cannot know, so it never holds the
 * reminder open (the reminder names it). No tier saved: the owner only.
 */
export function flReminderRecipients(
  tier: FlTier | null | undefined,
): readonly FlNoticeRecipient[] {
  if (tier === "subcontractor" || tier === "sub-subcontractor") return ["owner", "contractor"];
  return FL_REMINDER_RECIPIENTS;
}

export type FlServedBasis = "mailing" | "returned" | "delivery" | "posting";

export interface FlNoticeService {
  /** First day plus 45 days (§ 713.06(2)(a)). */
  serveBy: string;
  /** First day plus 40 days (§ 713.18(2)(b)). */
  mailBy: string;
  /** The day the notice counts as served, or null when a delivery date is needed and missing. */
  servedOn: string | null;
  /**
   * Why: mailed within 40 days (§ 713.18(2)), returned undelivered (§ 713.18(3)), delivered
   * (§ 713.18(1)(a)-(b)), or posted ((1)(c)).
   */
  basis: FlServedBasis;
  /** servedOn on or before serveBy; null when servedOn is unknown. */
  onTime: boolean | null;
}

export interface FlNoticeGiven {
  method: FlServiceMethod;
  /** The day mailed, handed to the carrier, delivered by hand, or posted. */
  on: string;
  /** The delivery date from the evidence of delivery, for a mailed or carried notice. */
  deliveredOn?: string | null;
  /** How it came back undelivered (§ 713.18(3)(a)2.), for a mailed or carried notice. */
  returned?: FlReturnReason | null;
}

function assertDate(iso: string, what: string) {
  if (!isIsoDate(iso)) throw new RangeError(`${what} must be a date (YYYY-MM-DD): ${iso}`);
}

/** When the notice to one person counts as served and whether that is within the 45 days. */
export function flNoticeService(firstFurnishedOn: string, given: FlNoticeGiven): FlNoticeService {
  const { serveBy, mailBy } = flNoticeDates(firstFurnishedOn);
  assertDate(given.on, "Date sent");
  const delivered = given.deliveredOn || null;
  if (delivered) {
    assertDate(delivered, "Date delivered");
    if (delivered < given.on) throw new RangeError("Delivered before it was sent");
  }
  const returned = given.returned || null;
  if (returned) {
    if (!FL_RETURN_REASONS.includes(returned)) throw new RangeError(`Not a way back: ${returned}`);
    if (given.method === "hand-delivery" || given.method === "posting") {
      throw new RangeError("Only a mailed or carried notice comes back undelivered");
    }
    if (delivered) throw new RangeError("A notice returned undelivered has no delivery date");
  }
  if (given.method === "hand-delivery" || given.method === "posting") {
    const servedOn = given.on;
    return {
      serveBy,
      mailBy,
      servedOn,
      basis: given.method === "posting" ? "posting" : "delivery",
      onTime: servedOn <= serveBy,
    };
  }
  if (FL_MAIL_ON_MAILING.includes(given.method) && given.on <= mailBy) {
    return { serveBy, mailBy, servedOn: given.on, basis: "mailing", onTime: true };
  }
  if (returned) {
    return { serveBy, mailBy, servedOn: given.on, basis: "returned", onTime: given.on <= serveBy };
  }
  return {
    serveBy,
    mailBy,
    servedOn: delivered,
    basis: "delivery",
    onTime: delivered ? delivered <= serveBy : null,
  };
}

/** One line on how the notice counts, for the log and the job history. */
export function flServiceText(s: FlNoticeService): string {
  if (s.basis === "mailing") {
    return `Served as of the day mailed, within the ${FL_NOTICE_MAIL_DAYS} days (§ 713.18(2)), if you keep the mail log or USPS tracking records.`;
  }
  if (s.basis === "returned" && s.servedOn) {
    const where =
      "if it went to the last address in the notice of commencement or an amendment (failing one, the building permit application, or the person's last known address)";
    return s.onTime
      ? `Returned undelivered: served as of the day mailed or shipped, ${s.servedOn}, within the ${FL_NOTICE_DAYS} days (§ 713.18(3)), ${where}. Keep the returned envelope.`
      : `Returned undelivered: served as of the day mailed or shipped, ${s.servedOn}, after the ${FL_NOTICE_DAYS} days ended ${s.serveBy} (§ 713.18(3)): "the failure to serve the notice, or to timely serve it, is a complete defense to enforcement of a lien" (§ 713.06(2)(a)).`;
  }
  if (s.servedOn === null) {
    return `Mailed or sent after the ${FL_NOTICE_MAIL_DAYS} days or by carrier: served when delivered. Enter the delivery date from the evidence of delivery (§ 713.18(1)(b)).`;
  }
  const when = s.basis === "posting" ? "Posted" : "Served";
  return s.onTime
    ? `${when} ${s.servedOn}, within the ${FL_NOTICE_DAYS} days (§ 713.06(2)(a)).`
    : `${when} ${s.servedOn}, after the ${FL_NOTICE_DAYS} days ended ${s.serveBy}: "the failure to serve the notice, or to timely serve it, is a complete defense to enforcement of a lien" (§ 713.06(2)(a)).`;
}
