import type { NoticeForm } from "./notices.ts";
import type { BlockTemplate, FieldSpec, ValidationError, WaiverData } from "./types.ts";
import { checkClaimAmount, isIsoDate } from "./validate.ts";

/**
 * Florida's Claim of Lien, Fla. Stat. § 713.08: what every lienor (laborers and persons in privity
 * included) records in the clerk's office to perfect a construction lien. Subsection (3) says the
 * claim "shall be sufficient if it is in substantially the following form, and includes the
 * following warning", so the form is printed whole, word for word, warning first.
 *
 * Wording copied from the Florida Senate's published 2026 Florida Statutes on 2026-12-01 (snapshot in
 * sources/fl-713-08.txt). Where the form prints "____, (year)" after a date the day is filled whole
 * (e.g. "March 3, 2026"), and its "$" before an amount is carried by the amount ("$48,250.00").
 * Where the statute prints a caption in place of a blank ("(Legal description of real property)",
 * "(Signature)") the caption became the field's label or the signature line's. Both bracketed
 * capacities, "(the lienor herein) (the agent of the lienor herein ____)", print as the statute
 * prints them, the agent's blank filled with the lienor's name; the signer strikes the one that does
 * not apply, which the notes say. test/fl-lien.test.ts checks the whole form, and every phrase the
 * notes quote, against the snapshot.
 *
 * Dates: recorded "not later than 90 days after the final furnishing" (§ 713.08(5)) and served on the
 * owner "before recording or within 15 days after recording" (§ 713.08(4)(c)), counted here in
 * calendar days and never moved later, as fl-notice.ts counts the Notice to Owner.
 *
 * Not encoded: the termination rule of § 713.08(5) (90 days after a terminated original contract,
 * when earlier), a property in two or more counties (one recording per county, named in the notes),
 * specially fabricated materials stated apart (§ 713.08(1)(c), in the notes), and a court's
 * order to show cause (§ 713.21(4)).
 *
 * The lien's life (§ 713.22, snapshot in sources/fl-713-22.txt, fetched 2026-12-06): it "does not
 * continue for a longer period than 1 year after the claim of lien has been recorded" (or after an
 * amended claim showing a later last day is recorded) unless an action to enforce it is begun
 * (`flLienEnforceBy`), and an owner's recorded notice of contest cuts that to "60 days after service
 * of such notice" (`flContestSuitBy`), after which the lien "is extinguished automatically".
 */

export const FL_CLAIM_OF_LIEN_ID = "FL/claim-of-lien/statutory";
export const FL_LIEN_SOURCE_URL = "https://www.flsenate.gov/Laws/Statutes/2026/713.08";
export const FL_LIEN_CHECKED_ON = "2026-12-01";

/** § 713.08(5): "not later than 90 days after the final furnishing". */
export const FL_LIEN_RECORD_DAYS = 90;
/** § 713.08(4)(c): served on the owner "before recording or within 15 days after recording". */
export const FL_LIEN_SERVE_DAYS = 15;

const DAY_MS = 86_400_000;
function addDays(iso: string, n: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

function assertDate(iso: string, what: string): void {
  if (!isIsoDate(iso)) throw new RangeError(`${what} must be a date (YYYY-MM-DD): ${iso}`);
}

/** The last day to record the claim of lien: 90 calendar days after the last day of furnishing. */
export function flLienRecordBy(lastFurnishedOn: string): string {
  assertDate(lastFurnishedOn, "Last-furnished date");
  return addDays(lastFurnishedOn, FL_LIEN_RECORD_DAYS);
}

/** The last day to serve the recorded claim on the owner: 15 calendar days after recording. */
export function flLienServeBy(recordedOn: string): string {
  assertDate(recordedOn, "Recording date");
  return addDays(recordedOn, FL_LIEN_SERVE_DAYS);
}

/** § 713.22(1): "not ... longer ... than 1 year after the claim of lien has been recorded". */
export const FL_LIEN_LIFE_YEARS = 1;
/** § 713.22(2): suit "within 60 days after service of such notice" of contest. */
export const FL_CONTEST_SUIT_DAYS = 60;
export const FL_LIEN_DURATION_URL = "https://www.flsenate.gov/Laws/Statutes/2026/713.22";

/**
 * The last day to begin an action to enforce the lien: one year after the claim (or an amended
 * claim showing a later last day furnished) was recorded, the same month and day a year on. A claim
 * recorded on 29 February runs to 28 February, the earlier reading, so the date is never late.
 */
export function flLienEnforceBy(recordedOn: string): string {
  assertDate(recordedOn, "Recording date");
  const [y, m, d] = recordedOn.split("-").map(Number) as [number, number, number];
  const year = y + FL_LIEN_LIFE_YEARS;
  const last = new Date(Date.UTC(year, m, 0)).getUTCDate();
  return `${year}-${String(m).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

/** The last day to sue after the owner's notice of contest is served: 60 calendar days after service. */
export function flContestSuitBy(contestServedOn: string): string {
  assertDate(contestServedOn, "Contest service date");
  return addDays(contestServedOn, FL_CONTEST_SUIT_DAYS);
}

const f = (
  key: string,
  label: string,
  type: FieldSpec["type"],
  required: boolean,
  help: string,
): FieldSpec => ({ key, label, type, required, help });

const FL_LIEN_FIELDS: readonly FieldSpec[] = [
  f(
    "notaryState",
    "State of (where it is signed)",
    "text",
    false,
    "The state where the signer appears before the notary, usually Florida. Left blank, a line prints.",
  ),
  f(
    "notaryCounty",
    "County of (where it is signed)",
    "text",
    false,
    "The county where the signer appears before the notary. Left blank, a line prints.",
  ),
  f(
    "affiant",
    "Who signs it before the notary",
    "text",
    false,
    "The lienor, or the person signing for the company (an agent acquainted with the facts, § 713.08(2)), e.g. Maria Lopez, President. Left blank, a line prints.",
  ),
  f("lienorName", "Lienor's name", "text", true, "Your company's name, the lienor."),
  f(
    "lienorAddress",
    "Lienor's address",
    "multiline",
    true,
    "Where notices or process may be served on you (§ 713.08(1)(a)).",
  ),
  f(
    "contractedWith",
    "In accordance with a contract with",
    "text",
    true,
    "The party you contracted with or were employed by: the contractor, or the subcontractor that hired you. For a contractor, the owner.",
  ),
  f(
    "workDescription",
    "Labor, services, or materials consisting of",
    "multiline",
    true,
    "E.g. electrical rough-in and finish, labor and materials. Materials fabricated off site and not installed are stated apart, with their price (§ 713.08(1)(c)).",
  ),
  f(
    "propertyCounty",
    "County where the property is",
    "text",
    true,
    'The form reads "real property in ____ County, Florida"; the claim is recorded with this county\'s clerk, e.g. Hillsborough.',
  ),
  f(
    "propertyDescription",
    "Legal description of real property",
    "multiline",
    true,
    "Sufficient for identification: lot, block and subdivision, or metes and bounds, from the notice of commencement, the deed or the property appraiser. A street address alone may not be enough.",
  ),
  f(
    "owner",
    "Owned by",
    "text",
    true,
    "The owner, as on the notice of commencement or the property appraiser's record.",
  ),
  f(
    "totalValue",
    "Total value",
    "text",
    true,
    "The contract price or value of what you furnished, change orders included, e.g. $186,400.00.",
  ),
  f(
    "amountUnpaid",
    "Remains unpaid",
    "text",
    true,
    "What is still unpaid for it, retainage included, plus unpaid finance charges due under your contract, e.g. $48,250.00. Sworn to, so check it against your books.",
  ),
  f(
    "firstFurnishedOn",
    "First of the items furnished on",
    "date",
    true,
    "The first day you furnished labor, services or materials on the job.",
  ),
  f(
    "lastFurnishedOn",
    "Last of the items furnished on",
    "date",
    true,
    "The last day you furnished them. The 90 days to record count from it (§ 713.08(5)); warranty and punch work may not count.",
  ),
  f(
    "ntoServedOn",
    "Notice to owner served on",
    "date",
    false,
    "Only if you are not in privity with the owner (a subcontractor, sub-subcontractor or supplier). Left blank, a line prints.",
  ),
  f(
    "ntoServedBy",
    "Notice to owner served by",
    "text",
    false,
    "How it was served, e.g. certified mail 9407 1118 9876 5432 1012 34.",
  ),
  f(
    "contractorCopyOn",
    "Copy of the notice served on the contractor on",
    "date",
    false,
    "If required: a sub-subcontractor or a supplier to a subcontractor serves the contractor a copy (§ 713.06(2)(a)).",
  ),
  f("contractorCopyBy", "Copy to the contractor served by", "text", false, "How it was served."),
  f(
    "subcontractorName",
    "The subcontractor served a copy",
    "text",
    false,
    "If required: a supplier to a sub-subcontractor serves the subcontractor a copy when it knows the name and address.",
  ),
  f(
    "subcontractorCopyOn",
    "Copy served on the subcontractor on",
    "date",
    false,
    "The day the subcontractor's copy was served.",
  ),
  f(
    "subcontractorCopyBy",
    "Copy to the subcontractor served by",
    "text",
    false,
    "How it was served.",
  ),
];

/** The warning § 713.08(3) requires the claim to include, in capitals as the statute prints it. */
export const FL_LIEN_WARNING =
  "THIS LEGAL DOCUMENT REFLECTS THAT A CONSTRUCTION LIEN HAS BEEN PLACED ON THE REAL PROPERTY LISTED HEREIN. UNLESS THE OWNER OF SUCH PROPERTY TAKES ACTION TO SHORTEN THE TIME PERIOD, THIS LIEN MAY REMAIN VALID FOR ONE YEAR FROM THE DATE OF RECORDING, AND SHALL EXPIRE AND BECOME NULL AND VOID THEREAFTER UNLESS LEGAL PROCEEDINGS HAVE BEEN COMMENCED TO FORECLOSE OR TO DISCHARGE THIS LIEN.";

const FL_LIEN_BODY: readonly BlockTemplate[] = [
  { type: "notice", text: "WARNING!" },
  { type: "notice", text: FL_LIEN_WARNING },
  { type: "title", text: "CLAIM OF LIEN" },
  { type: "field", label: "State of", value: "{{notaryState}}" },
  { type: "field", label: "County of", value: "{{notaryCounty}}" },
  { type: "spacer" },
  {
    type: "paragraph",
    text: "Before me, the undersigned notary public, personally appeared {{affiant}}, who was duly sworn and says that she or he is (the lienor herein) (the agent of the lienor herein {{lienorName}}), whose address is {{lienorAddress}}; and that in accordance with a contract with {{contractedWith}}, lienor furnished labor, services, or materials consisting of {{workDescription}} on the following described real property in {{propertyCounty}} County, Florida:",
  },
  { type: "paragraph", text: "{{propertyDescription}}" },
  {
    type: "paragraph",
    text: "owned by {{owner}} of a total value of {{totalValue}}, of which there remains unpaid {{amountUnpaid}}, and furnished the first of the items on {{firstFurnishedOn}}, and the last of the items on {{lastFurnishedOn}}; and (if the lien is claimed by one not in privity with the owner) that the lienor served her or his notice to owner on {{ntoServedOn}}, by {{ntoServedBy}}; and (if required) that the lienor served copies of the notice on the contractor on {{contractorCopyOn}}, by {{contractorCopyBy}} and on the subcontractor, {{subcontractorName}}, on {{subcontractorCopyOn}}, by {{subcontractorCopyBy}}.",
  },
  { type: "spacer" },
  { type: "signature", lines: [{ label: "Signature", value: "" }] },
  {
    type: "paragraph",
    text: "Sworn to (or affirmed) and subscribed before me this ____ day of ________, ____, by {{affiant}}.",
  },
  {
    type: "signature",
    lines: [
      { label: "Signature of Notary Public - State of Florida", value: "" },
      { label: "Print, Type, or Stamp Commissioned Name of Notary Public", value: "" },
    ],
  },
  { type: "paragraph", text: "Personally Known ____ OR Produced Identification ____" },
  { type: "paragraph", text: "Type of Identification Produced ____________" },
];

/** Both amounts must read as dollars, and the unpaid amount cannot exceed the total value. */
function checkAmounts(data: WaiverData): ValidationError[] {
  const errors = [
    ...checkClaimAmount(data.totalValue, "totalValue", "Total value"),
    ...checkClaimAmount(data.amountUnpaid, "amountUnpaid", "Remains unpaid"),
  ];
  // Compare the amounts only when both read as dollars, but always check the dates below: an
  // early return here hid a reversed date range behind a $0.00 total (red team 2026-12-05).
  const dollars = (v: unknown) => Number(String(v ?? "").replace(/[$,\s]/g, ""));
  if (errors.length === 0 && dollars(data.amountUnpaid) > dollars(data.totalValue)) {
    errors.push({
      field: "amountUnpaid",
      code: "INVALID_MONEY",
      message: `Remains unpaid (${String(data.amountUnpaid).trim()}) is more than the total value (${String(data.totalValue).trim()}).`,
    });
  }
  const first = typeof data.firstFurnishedOn === "string" ? data.firstFurnishedOn : "";
  const last = typeof data.lastFurnishedOn === "string" ? data.lastFurnishedOn : "";
  if (isIsoDate(first) && isIsoDate(last) && last < first) {
    errors.push({
      field: "lastFurnishedOn",
      code: "INVALID_DATE",
      message: `The last day furnished (${last}) is before the first (${first}).`,
    });
  }
  return errors;
}

/** Florida's Claim of Lien, Fla. Stat. § 713.08(3). */
export function flClaimOfLien(): NoticeForm {
  return {
    id: FL_CLAIM_OF_LIEN_ID,
    state: "FL",
    title: "Claim of Lien",
    citation: {
      text: "Fla. Stat. § 713.08",
      officialUrl: FL_LIEN_SOURCE_URL,
      verification: {
        status: "verified",
        checkedOn: FL_LIEN_CHECKED_ON,
        sourceUrl: FL_LIEN_SOURCE_URL,
        checkedBy: "sources/fl-713-08.txt; test/fl-lien.test.ts",
      },
    },
    sendTo:
      "the clerk's office of the county where the property is (each county, if more than one), with a copy served on the owner",
    fields: FL_LIEN_FIELDS,
    body: FL_LIEN_BODY,
    attachment: null,
    crossCheck: checkAmounts,
    notes: [
      'Who records it: "every lienor, including laborers and persons in privity, shall record a claim of lien" to perfect the lien (Fla. Stat. § 713.08(1)). The form here is § 713.08(3)\'s, printed whole, with the warning it requires.',
      'Deadline: it "may be recorded at any time during the progress of the work or thereafter but not later than 90 days after the final furnishing of the labor or services or materials by the lienor" (§ 713.08(5)). PayApps counts 90 calendar days from the last day you enter and does not move the date for a weekend or holiday. If the original contract was terminated, the 90 days can run from the termination instead, whichever is first (§ 713.08(5)).',
      'Where: "The claim of lien shall be recorded in the clerk’s office." Property in more than one county: "the claim of lien shall be recorded in the clerk’s office in each of such counties" (§ 713.08(5)). Clerks have their own recording rules (margins, a return address, fees): check the county\'s.',
      'Signing: it "shall be signed and sworn to or affirmed by the lienor or the lienor’s agent acquainted with the facts stated therein" (§ 713.08(2)), before a notary. Strike the capacity that does not apply: "(the lienor herein)" when the lienor signs, "(the agent of the lienor herein ...)" when someone signs for the company.',
      'Serve the owner: "Failure to serve any claim of lien in the manner provided in s. 713.18 before recording or within 15 days after recording shall render the claim of lien voidable" to the extent it prejudiced someone (§ 713.08(4)(c)). Enter the recording day and PayApps shows the 15th day.',
      'Notice to owner: a lienor not in privity with the owner states "the date and method of service of the notice to owner", and one not in privity with the contractor or subcontractor the date and method of the copy served on it (§ 713.08(1)(h)). PayApps fills them from the notices recorded under “Notices served (Florida)”. Without a timely Notice to Owner the lien cannot be enforced (§ 713.06(2)(a)).',
      '"Materials specially fabricated at a place other than the site of the improvement for incorporation in the improvement but not so incorporated and the contract price or value thereof shall be separately stated in the claim of lien" (§ 713.08(1)(c)). The amount unpaid includes "unpaid finance charges due under the lienor’s contract" (§ 713.08(1)(g)).',
      'Mistakes: "the negligent inclusion or omission of any information in the claim of lien which has not prejudiced the owner does not constitute a default that operates to defeat an otherwise valid lien" (§ 713.08(3)), and a recorded claim "may be amended at any time during the period allowed for recording" (§ 713.08(4)(b)). Overstating the amount on purpose can make the lien fraudulent (§ 713.31): claim only what is owed.',
      "Not covered here: public jobs and payment bonds (§ 255.05, § 713.23), where a claim against the bond replaces the lien.",
    ],
  };
}
