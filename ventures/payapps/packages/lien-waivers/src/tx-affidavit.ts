import type { NoticeForm } from "./notices.ts";
import { TX_NOTICE_SOURCE_URL } from "./tx-notice.ts";
import type { BlockTemplate, FieldSpec, ValidationError, WaiverData } from "./types.ts";

/**
 * The Texas lien affidavit, Tex. Prop. Code § 53.054: what a contractor, subcontractor or supplier
 * files with the county clerk to claim a mechanic's lien (the deadline is § 53.052, counted in
 * tx-dates.ts).
 *
 * Unlike the notices of claim (tx-notice.ts), the statute prescribes no form. It says the affidavit
 * "must contain substantially" eight items, so, as with the Miller Act notice (us-miller.ts), each
 * item's heading is the statute's own phrase and the title, the caption, the sworn sentence, the
 * signature block and the notary's jurat are this package's wording, which the notes say. Items (3)'s
 * months and (8)'s notices are asked "for a claimant other than an original contractor" only, so
 * both are left off when blank. A homestead affidavit adds § 53.254(f)'s notice at the top of the
 * page, word for word.
 *
 * test/tx-affidavit.test.ts checks every heading, the homestead notice and every quoted phrase in the
 * notes against the snapshot (sources/tx-53-054.txt).
 *
 * Not encoded: the homestead's other requirements (§ 53.254(a)-(e), (g): a written contract signed
 * by both spouses before the work and filed with the county clerk), which the notes point to, and
 * public works (bond claims under Gov't Code ch. 2253).
 */

export const TX_LIEN_AFFIDAVIT_ID = "TX/lien-affidavit/53.054";
/** The same affidavit claiming a lien for retainage only (§ 53.052(d), § 53.057(f)). */
export const TX_RETAINAGE_AFFIDAVIT_ID = "TX/lien-affidavit/53.054/retainage";
export const TX_AFFIDAVIT_CHECKED_ON = "2026-11-29";

/** § 53.054(a)'s items, word for word, used as the affidavit's headings. */
export const TX_AFFIDAVIT_PHRASES = {
  amount: "a sworn statement of the amount of the claim",
  owner: "the name and last known address of the owner or reputed owner",
  work: "a general statement of the kind of work done and materials furnished by the claimant",
  months:
    "a statement of each month in which the work was done and materials furnished for which payment is requested",
  employer:
    "the name and last known address of the person by whom the claimant was employed or to whom the claimant furnished the materials or labor",
  original: "the name and last known address of the original contractor",
  property:
    "a description, legally sufficient for identification, of the property sought to be charged with the lien",
  claimant: "the claimant's name, mailing address, and, if different, physical address",
  notices:
    "a statement identifying the date each notice of the claim was sent to the owner and the method by which the notice was sent",
} as const;

/** § 53.254(f): the notice at the top of an affidavit that relates to a homestead. */
export const TX_HOMESTEAD_NOTICE =
  "NOTICE: THIS IS NOT A LIEN. THIS IS ONLY AN AFFIDAVIT CLAIMING A LIEN.";

const f = (
  key: string,
  label: string,
  type: FieldSpec["type"],
  required: boolean,
  help: string,
): FieldSpec => ({ key, label, type, required, help });

const WORK_FIELDS: readonly FieldSpec[] = [
  f(
    "county",
    "County where the property is",
    "text",
    true,
    "The affidavit is filed with this county's clerk (§ 53.052(e)), e.g. Travis.",
  ),
  f(
    "affiant",
    "Who signs it: name and title",
    "text",
    true,
    "The person claiming the lien, or someone signing on the company's behalf, e.g. Maria Lopez, President.",
  ),
  f(
    "amountClaimed",
    "Amount of the claim",
    "text",
    true,
    "What is unpaid for this job's labor and materials, e.g. $48,250.00. Sworn to, so check it against your books.",
  ),
  f(
    "owner",
    "Owner or reputed owner: name and last known address",
    "multiline",
    true,
    "The property's owner, as on the deed or the appraisal district's record, and their last known address.",
  ),
  f(
    "workDescription",
    "The kind of work done and materials furnished",
    "multiline",
    true,
    "A general statement, e.g. electrical labor and materials for the building's rough-in and finish. Individual items are not needed (§ 53.054(c)).",
  ),
  f(
    "workMonths",
    "Each month the work was done for which payment is requested (not for an original contractor)",
    "multiline",
    false,
    "E.g. March 2026, April 2026. An original contractor (who contracted with the owner) leaves it blank and it is left off.",
  ),
  f(
    "employedBy",
    "Who you were employed by or furnished the work to: name and last known address",
    "multiline",
    true,
    "The party you contracted with: the general contractor, or the subcontractor that hired you. For an original contractor, the owner.",
  ),
  f(
    "originalContractor",
    "Original contractor: name and last known address",
    "multiline",
    true,
    "The general contractor whose contract is with the owner. If that is you, your own company.",
  ),
  f(
    "propertyDescription",
    "Legal description of the property",
    "multiline",
    true,
    "Legally sufficient to identify it: lot, block and subdivision, or metes and bounds, from the deed or the appraisal district. A street address alone may not be enough.",
  ),
  f(
    "claimant",
    "Your company: name, mailing address and, if different, physical address",
    "multiline",
    true,
    "The company claiming the lien.",
  ),
  f(
    "noticesSent",
    "Each notice of claim sent to the owner: date and method (not for an original contractor)",
    "multiline",
    false,
    "One line per notice, e.g. 2026-05-12, notice of claim for March 2026 work, certified mail 9407 1118 9876 5432 1012 34. An original contractor leaves it blank and it is left off.",
  ),
];

/** The retainage affidavit asks the same, with the amount as retainage and when the original contract ended. */
const RETAINAGE_FIELDS: readonly FieldSpec[] = WORK_FIELDS.flatMap((x): FieldSpec[] => {
  if (x.key === "amountClaimed") {
    return [
      {
        ...x,
        label: "Unpaid retainage claimed",
        help: "The retainage withheld under your contract and still unpaid, e.g. $12,400.00. Sworn to, so check it against your books.",
      },
    ];
  }
  if (x.key === "workMonths") {
    return [
      {
        ...x,
        label: "Each month the work was done for which payment is requested",
        required: true,
        help: "The months of the work the retainage was withheld from, e.g. March 2026, April 2026.",
      },
    ];
  }
  if (x.key === "noticesSent") {
    return [
      {
        ...x,
        label: "Each notice of claim sent to the owner: date and method",
        required: true,
        help: "The § 53.057 notice of claim for unpaid retainage, and any monthly notice that claimed retainage, one line each with its date and method.",
      },
    ];
  }
  if (x.key === "propertyDescription") {
    return [
      x,
      f(
        "originalContractEnded",
        "How and when the original contract ended",
        "text",
        true,
        "E.g. completed on 2026-10-14. The affidavit is due the 15th day of the third month after that month (§ 53.052(d)).",
      ),
    ];
  }
  return [x];
});

const cap = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;
const P = TX_AFFIDAVIT_PHRASES;

function body(homestead: boolean, retainage: boolean): BlockTemplate[] {
  return [
    ...(homestead ? [{ type: "notice", text: TX_HOMESTEAD_NOTICE } as const] : []),
    {
      type: "title",
      text: retainage
        ? "AFFIDAVIT CLAIMING A MECHANIC'S AND MATERIALMAN'S LIEN FOR RETAINAGE"
        : "AFFIDAVIT CLAIMING A MECHANIC'S AND MATERIALMAN'S LIEN",
    },
    {
      type: "paragraph",
      text: retainage
        ? "Tex. Prop. Code §§ 53.052(d), 53.054 and 53.057"
        : "Tex. Prop. Code §§ 53.052 and 53.054",
    },
    { type: "field", label: "State of Texas, County of", value: "{{county}}" },
    { type: "spacer" },
    {
      type: "paragraph",
      text: "Before me, the undersigned notary, personally appeared {{affiant}}, who, being duly sworn, stated on oath that the affiant is the claimant named below or is authorized to make this affidavit on the claimant's behalf, that the affiant has personal knowledge of the facts stated in it, and that they are true and correct:",
    },
    { type: "heading", text: `1. ${cap(P.amount)}:` },
    {
      type: "paragraph",
      text: retainage
        ? "The amount of the claim, after all just credits and offsets, is {{amountClaimed}}, retainage withheld under the claimant's contract, which is unpaid and owed to the claimant."
        : "The amount of the claim, after all just credits and offsets, is {{amountClaimed}}, which is unpaid and owed to the claimant.",
    },
    { type: "heading", text: `2. ${cap(P.owner)}:` },
    { type: "paragraph", text: "{{owner}}" },
    { type: "heading", text: `3. ${cap(P.work)}:` },
    { type: "paragraph", text: "{{workDescription}}" },
    { type: "heading", text: `${cap(P.months)}:` },
    { type: "paragraph", text: "{{workMonths}}" },
    { type: "heading", text: `4. ${cap(P.employer)}:` },
    { type: "paragraph", text: "{{employedBy}}" },
    { type: "heading", text: `5. ${cap(P.original)}:` },
    { type: "paragraph", text: "{{originalContractor}}" },
    { type: "heading", text: `6. ${cap(P.property)}:` },
    { type: "paragraph", text: "{{propertyDescription}}" },
    ...(retainage
      ? ([
          {
            type: "paragraph",
            text: "The original contract under which the claimant performed was {{originalContractEnded}}.",
          },
        ] as const)
      : []),
    { type: "heading", text: `7. ${cap(P.claimant)}:` },
    { type: "paragraph", text: "{{claimant}}" },
    { type: "heading", text: `8. ${cap(P.notices)}:` },
    { type: "paragraph", text: "{{noticesSent}}" },
    { type: "spacer" },
    {
      type: "paragraph",
      text: retainage
        ? "The claimant claims a lien for unpaid retainage on the property described above and on the improvements on it to secure the amount of the claim."
        : "The claimant claims a lien on the property described above and on the improvements on it to secure the amount of the claim.",
    },
    {
      type: "signature",
      lines: [
        { label: "Signature of affiant", value: "" },
        { label: "Name and title", value: "{{affiant}}" },
      ],
    },
    { type: "spacer" },
    {
      type: "paragraph",
      text: "Sworn to and subscribed before me on ________________, by {{affiant}}.",
    },
    {
      type: "signature",
      lines: [
        { label: "Notary Public, State of Texas", value: "" },
        { label: "My commission expires", value: "" },
      ],
    },
  ];
}

/** The sworn amount must read as an amount owed: "$0", "none" or "-5" is refused before printing. */
function checkAmount(data: WaiverData): ValidationError[] {
  const raw = typeof data.amountClaimed === "string" ? data.amountClaimed.trim() : "";
  if (!raw) return [];
  const n = Number(raw.replace(/[$,\s]/g, ""));
  if (Number.isFinite(n) && n > 0) return [];
  return [
    {
      field: "amountClaimed",
      code: "INVALID_MONEY",
      message: `Amount of the claim (${raw}) must be an amount owed, e.g. $48,250.00.`,
    },
  ];
}

/** What the retainage affidavit adds to the notes, quoting §§ 53.052(d) and 53.057 (sources/tx-53-notices.txt). */
const RETAINAGE_NOTES: readonly string[] = [
  "For retainage: \"A claimant other than an original contractor claiming a lien for retainage must file an affidavit with the county clerk not later than the 15th day of the third month after the month in which the original contract under which the claimant performed was completed, terminated, or abandoned\" (§ 53.052(d)). The month counts from the original contract (the GC's with the owner), not from your own contract's end. An original contractor files under § 53.052(a) with the rest of its claim, not this version.",
  'The retainage lien also needs the notice of claim for unpaid retainage: "a claimant other than an original contractor whose contract provides for retainage must give notice under this section for a lien for unpaid retainage to be valid" (§ 53.057(a)), unless the retainage was claimed in a monthly notice. List it in item 8.',
  'With the notice and this affidavit, "A claimant has a lien on, and the owner is personally liable to the claimant for, the reserved funds under Subchapter E" if the claimant also "gives the notice of the filed affidavit as required by Section 53.055" (§ 53.057(f)).',
];

/**
 * The § 53.054 lien affidavit. `homestead` puts § 53.254(f)'s notice at the top of the page; the
 * homestead's other requirements are in the notes, not checked.
 */
export function txLienAffidavit(
  opts: { homestead?: boolean; retainage?: boolean } = {},
): NoticeForm {
  const homestead = opts.homestead === true;
  const retainage = opts.retainage === true;
  const what = retainage ? "Texas lien affidavit for retainage" : "Texas lien affidavit";
  return {
    id: retainage ? TX_RETAINAGE_AFFIDAVIT_ID : TX_LIEN_AFFIDAVIT_ID,
    state: "TX",
    title: homestead ? `${what} (homestead), § 53.054` : `${what}, § 53.054`,
    citation: {
      text: "Tex. Prop. Code § 53.054",
      officialUrl: TX_NOTICE_SOURCE_URL,
      verification: {
        status: "verified",
        checkedOn: TX_AFFIDAVIT_CHECKED_ON,
        sourceUrl: TX_NOTICE_SOURCE_URL,
        checkedBy: retainage
          ? "sources/tx-53-054.txt, sources/tx-53-notices.txt; test/tx-affidavit.test.ts"
          : "sources/tx-53-054.txt; test/tx-affidavit.test.ts",
      },
    },
    sendTo: retainage
      ? "the county clerk of the county where the property is, then a copy to the owner and the original contractor"
      : "the county clerk of the county where the property is, then a copy to the owner (and, for a subcontractor or supplier, the original contractor)",
    fields: retainage ? RETAINAGE_FIELDS : WORK_FIELDS,
    body: body(homestead, retainage),
    attachment: null,
    omitIfBlank: retainage ? [] : ["workMonths", "noticesSent"],
    crossCheck: checkAmount,
    notes: [
      "What it holds: the affidavit \"must be signed by the person claiming the lien or by another person on the claimant's behalf and must contain substantially\" eight items (Tex. Prop. Code § 53.054(a)). Each heading here is one of them, in the statute's words. The statute sets no form: the title, the caption, the sworn sentences and the notary's block are PayApps' wording.",
      retainage
        ? 'Items 3 (the months) and 8 (the notices) are asked "for a claimant other than an original contractor" (§ 53.054(a)(3), (8)), which a retainage claimant is: both are required here.'
        : 'Items 3 (the months) and 8 (the notices) are asked "for a claimant other than an original contractor" (§ 53.054(a)(3), (8)): a subcontractor or supplier lists every month of unpaid work and every notice of claim sent to the owner, with its date and method. Left blank, they are left off.',
      '"The affidavit is not required to set forth individual items of work done or material furnished or specially fabricated. The affidavit may use any abbreviations or symbols customary in the trade" (§ 53.054(c)).',
      '"The claimant may attach to the affidavit a copy of any applicable written agreement or contract and a copy of each notice sent to the owner" (§ 53.054(b)).',
      "Sign it before a notary, then file it with the county clerk of the county where the property is (§ 53.052(e)) by the date on the job's Texas notice panel. Many clerks have their own recording rules (margins, paper size, a return address): check the county's.",
      'Within five days of filing, "send a copy of the affidavit to the owner or reputed owner at the owner\'s last known business or residence address"; a claimant that is not an original contractor "must also send a copy of the affidavit to the original contractor" (§ 53.055). Record each copy on the job.',
      'A homestead: "An affidavit for lien filed under this subchapter that relates to a homestead must contain the following notice conspicuously printed, stamped, or typed in a size equal to at least 10-point boldface or the computer equivalent, at the top of the page" (§ 53.254(f)); the homestead version prints it. A lien on a homestead also needs a written contract signed before the work and filed with the county clerk (§ 53.254): ask a construction lawyer first.',
      ...(retainage ? RETAINAGE_NOTES : []),
      "These are the rules for an original contract signed on or after 1 January 2022 (H.B. 2237, 2021). Public works are bond claims under Gov't Code ch. 2253, not covered here.",
    ],
  };
}

/** The retainage version (§ 53.052(d)); zero-argument, so test/required-fields.test.ts pins its fields. */
export function txRetainageAffidavit(): NoticeForm {
  return txLienAffidavit({ retainage: true });
}
