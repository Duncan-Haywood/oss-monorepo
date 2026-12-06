import type { NoticeForm } from "./notices.ts";
import type { BlockTemplate, FieldSpec, ValidationError, WaiverData } from "./types.ts";
import { checkClaimAmount } from "./validate.ts";

/**
 * Florida's Contractor's Final Payment Affidavit, Fla. Stat. § 713.06(3)(d)1: what a contractor (the
 * one in privity with the owner) gives the owner when final payment comes due, and at least 5 days
 * before suing to enforce its lien. It swears that every lienor under the direct contract is paid in
 * full, or lists each one who is not with the amount due. The statute says the affidavit "must be in
 * substantially the following form", so the form is printed whole, word for word.
 *
 * Wording copied from the Florida Senate's published 2026 Florida Statutes on 2026-12-02 (snapshot in
 * sources/fl-713-06-3d.txt). Where the statute prints a caption in place of a blank ("(name of
 * affiant)", "(title of affiant)") the caption became the field's label; the "$" before the amount's
 * blank is carried by the amount ("$48,250.00"). The table's two headings, NAME OF LIENOR and AMOUNT
 * DUE, print over one line per unpaid lienor ("Name: $amount"), or "None." when every lienor is paid.
 * test/fl-final-affidavit.test.ts checks the whole form, and every phrase the notes quote, against
 * the snapshot.
 *
 * Not encoded: the owner's side (subparagraphs 2 to 6: paying listed lienors direct, withholding the
 * final payment until the affidavit is given), which the notes summarise, and the progress-payment
 * use of the same affidavit (§ 713.06(3)(c)1), which the notes mention.
 */

export const FL_FINAL_AFFIDAVIT_ID = "FL/contractor-final-payment-affidavit/statutory";
export const FL_FINAL_AFFIDAVIT_SOURCE_URL = "https://www.flsenate.gov/Laws/Statutes/2026/713.06";
export const FL_FINAL_AFFIDAVIT_CHECKED_ON = "2026-12-02";

/** § 713.06(3)(d)1: delivered "at least 5 days before instituting an action" to enforce the lien. */
export const FL_FINAL_AFFIDAVIT_DAYS_BEFORE_SUIT = 5;

const f = (
  key: string,
  label: string,
  type: FieldSpec["type"],
  required: boolean,
  help: string,
): FieldSpec => ({ key, label, type, required, help });

const FIELDS: readonly FieldSpec[] = [
  f(
    "notaryCounty",
    "County of (where it is signed)",
    "text",
    false,
    "The Florida county where the signer appears before the notary. Left blank, a line prints.",
  ),
  f(
    "affiant",
    "Name of affiant",
    "text",
    false,
    "The person who signs it before the notary, with personal knowledge of the payments, e.g. Maria Lopez. Left blank, a line prints.",
  ),
  f(
    "affiantTitle",
    "Title of affiant",
    "text",
    false,
    "Their title at the company, e.g. President. Left blank, a line prints.",
  ),
  f(
    "contractorName",
    "Name of contractor's business",
    "text",
    true,
    "Your company's name: the contractor with the direct contract with the owner.",
  ),
  f(
    "owner",
    "Name of owner",
    "text",
    true,
    "The owner you contracted with, as on the contract or the notice of commencement.",
  ),
  f(
    "finalPaymentAmount",
    "Final payment from the Owner in the amount of",
    "text",
    true,
    "The final payment you are asking for, retainage included, e.g. $48,250.00.",
  ),
  f(
    "lienorsDue",
    "Lienors not paid in full, and the amount due each",
    "multiline",
    true,
    'One per line, the name then the amount due or to become due, e.g. "Bay Drywall Inc.: $12,400.00". Type None if every lienor under your contract is paid in full. Sworn to, so check it against your books.',
  ),
];

const BODY: readonly BlockTemplate[] = [
  { type: "title", text: "CONTRACTOR’S FINAL PAYMENT AFFIDAVIT" },
  { type: "paragraph", text: "State of Florida" },
  { type: "field", label: "County of", value: "{{notaryCounty}}" },
  { type: "spacer" },
  {
    type: "paragraph",
    text: "Before me, the undersigned authority, personally appeared {{affiant}}, who, after being first duly sworn, deposes and says of his or her personal knowledge the following:",
  },
  {
    type: "paragraph",
    text: "1. He or she is the {{affiantTitle}}, of {{contractorName}}, which does business in the State of Florida, hereinafter referred to as the “Contractor.”",
  },
  {
    type: "paragraph",
    text: "2. Contractor, pursuant to a contract with {{owner}}, hereinafter referred to as the “Owner,” has furnished or caused to be furnished labor, materials, and services for the construction of certain improvements to real property as more particularly set forth in said contract.",
  },
  {
    type: "paragraph",
    text: "3. This affidavit is executed by the Contractor in accordance with section 713.06 of the Florida Statutes for the purposes of obtaining final payment from the Owner in the amount of {{finalPaymentAmount}}.",
  },
  {
    type: "paragraph",
    text: "4. All work to be performed under the contract has been fully completed, and all lienors under the direct contract have been paid in full, except the following listed lienors:",
  },
  { type: "heading", text: "NAME OF LIENOR — AMOUNT DUE" },
  { type: "paragraph", text: "{{lienorsDue}}" },
  { type: "spacer" },
  { type: "paragraph", text: "Signed, sealed, and delivered this ____ day of ________, ____," },
  {
    type: "signature",
    lines: [
      { label: "By", value: "{{affiant}}" },
      { label: "Title of affiant", value: "{{affiantTitle}}" },
      { label: "Name of contractor’s business", value: "{{contractorName}}" },
    ],
  },
  {
    type: "paragraph",
    text: "Sworn to and subscribed before me this ____ day of ________ by {{affiant}}, who is personally known to me or produced ____________ as identification, and did take an oath.",
  },
  {
    type: "signature",
    lines: [
      { label: "Name of notary public", value: "" },
      { label: "Notary Public", value: "" },
      { label: "My Commission Expires", value: "" },
    ],
  },
];

export interface FlLienorDue {
  name: string;
  /** As typed, e.g. "$12,400.00". */
  amount: string;
}

const NONE = /^none\.?$/i;
/** A whole amount, anchored at both ends so it runs in linear time (CodeQL js/polynomial-redos). */
const AMOUNT = /^\$?\s?(?:\d{1,3}(?:,\d{3})*|\d+)(?:\.\d{2})?$/;
const SEPARATOR = /[\s:–—-]/;
const AMOUNT_OR_SEPARATOR = /[\s:–—\-$\d,.]/;
/** A character that can sit inside an amount, so an amount never starts straight after one. */
const DIGIT_PART = /[$\d,.]/;

/**
 * Splits "Bay Drywall Inc.: $12,400.00" into the shortest name and the longest amount at the end,
 * with any separators between them dropped (what `^(.*?)[\s:–—-]*(amount)$` matched, without the
 * regex's polynomial backtracking on long runs of digits). Null when the line does not end in one.
 */
function splitTrailingAmount(line: string): { name: string; amount: string } | null {
  // The amount and the separators before it only use these characters, so the name ends in this run.
  let runStart = line.length;
  while (runStart > 0 && AMOUNT_OR_SEPARATOR.test(line[runStart - 1] ?? "")) runStart--;
  for (let nameEnd = runStart; nameEnd < line.length; nameEnd++) {
    let amountStart = nameEnd;
    while (amountStart < line.length && SEPARATOR.test(line[amountStart] ?? "")) amountStart++;
    // No separator between name and amount means a cut inside one number ("$12,400.5" read as "$5").
    if (amountStart === nameEnd && nameEnd > 0 && DIGIT_PART.test(line[nameEnd - 1] ?? ""))
      continue;
    const amount = line.slice(amountStart);
    if (amount && AMOUNT.test(amount)) return { name: line.slice(0, nameEnd), amount };
  }
  return null;
}

/**
 * The lienor list as typed: "none" for None (or nothing), else one entry per line, each a name and
 * the amount at its end. Throws a RangeError naming the first line that is not that.
 */
export function parseLienorsDue(text: string): "none" | FlLienorDue[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0 || (lines.length === 1 && NONE.test(lines[0] ?? ""))) return "none";
  return lines.map((line) => {
    const m = splitTrailingAmount(line);
    const name = m?.name.trim() ?? "";
    const amount = m?.amount.replace(/\s/g, "") ?? "";
    if (!m || !name || checkClaimAmount(amount, "x", "x").length > 0) {
      throw new RangeError(
        `"${line}" needs a lienor's name and the amount due after it, e.g. "Bay Drywall Inc.: $12,400.00", or type None.`,
      );
    }
    return { name, amount: amount.startsWith("$") ? amount : `$${amount}` };
  });
}

/** One line per lienor, "Name: $amount", for the form; "None." when the list is empty. */
export function formatLienorsDue(list: "none" | readonly FlLienorDue[]): string {
  if (list === "none" || list.length === 0) return "None.";
  return list.map((l) => `${l.name}: ${l.amount}`).join("\n");
}

function crossCheck(data: WaiverData): ValidationError[] {
  const errors = checkClaimAmount(
    data.finalPaymentAmount,
    "finalPaymentAmount",
    "The final payment",
  );
  const raw = typeof data.lienorsDue === "string" ? data.lienorsDue : "";
  try {
    const list = parseLienorsDue(raw);
    if (list !== "none" && list.some((l) => NONE.test(l.name))) {
      errors.push({
        field: "lienorsDue",
        code: "INVALID_TEXT",
        message: "Type None alone, or list the lienors not paid in full.",
      });
    }
  } catch (e) {
    errors.push({ field: "lienorsDue", code: "INVALID_TEXT", message: (e as Error).message });
  }
  return errors;
}

/** Florida's Contractor's Final Payment Affidavit, Fla. Stat. § 713.06(3)(d)1. */
export function flFinalPaymentAffidavit(): NoticeForm {
  return {
    id: FL_FINAL_AFFIDAVIT_ID,
    state: "FL",
    title: "Contractor's Final Payment Affidavit",
    citation: {
      text: "Fla. Stat. § 713.06(3)(d)",
      officialUrl: FL_FINAL_AFFIDAVIT_SOURCE_URL,
      verification: {
        status: "verified",
        checkedOn: FL_FINAL_AFFIDAVIT_CHECKED_ON,
        sourceUrl: FL_FINAL_AFFIDAVIT_SOURCE_URL,
        checkedBy: "sources/fl-713-06-3d.txt; test/fl-final-affidavit.test.ts",
      },
    },
    sendTo:
      "the owner, signed before a notary, when final payment under the direct contract is due",
    fields: FIELDS,
    body: BODY,
    attachment: null,
    crossCheck,
    notes: [
      'Who gives it: the contractor, the one with the direct contract with the owner. "When the final payment under a direct contract becomes due the contractor: 1. The contractor shall give to the owner a final payment affidavit" (Fla. Stat. § 713.06(3)(d)1). A subcontractor or supplier is not asked for this one; if unpaid, its tool is the claim of lien.',
      'What it swears: "that all lienors under his or her direct contract who have timely served a notice to owner on the owner and the contractor have been paid in full or, if the fact be otherwise, showing the name of each such lienor who has not been paid in full and the amount due or to become due each for labor, services, or materials furnished" (§ 713.06(3)(d)1). PayApps lists the vendors on the job\'s subcontracts and purchase orders as a starting point; it does not know what you have paid them, so each amount is yours to type, and a vendor paid in full comes off the list.',
      'Without it: "The contractor shall have no lien or right of action against the owner for labor, services, or materials furnished under the direct contract while in default for not giving the owner the affidavit" (§ 713.06(3)(d)1).',
      'Before suing: "The contractor shall execute the affidavit and deliver it to the owner at least 5 days before instituting an action as a prerequisite to the institution of any action to enforce his or her lien under this chapter, even if the final payment has not become due because the contract is terminated for a reason other than completion and regardless of whether the contractor has any lienors working under him or her or not" (§ 713.06(3)(d)1).',
      'Mistakes: "the negligent inclusion or omission of any information in the affidavit which has not prejudiced the owner does not constitute a default that operates to defeat an otherwise valid lien" (§ 713.06(3)(d)1). That rule covers honest mistakes only: it is a sworn statement, so swear only what is true.',
      'What the owner does with it: if it "recites any outstanding bills", the owner may pay them direct after "at least 10 days’ written notice" and deduct them from what is due you (§ 713.06(3)(d)2), and "The owner shall retain the final payment due under the direct contract that shall not be disbursed until the contractor’s affidavit under subparagraph 1. has been furnished to the owner" (§ 713.06(3)(d)5).',
      "Progress payments: the owner may also require the same affidavit before any progress payment (§ 713.06(3)(c)1). The form here is worded for the final payment, as the statute's is.",
      "Not covered here: public jobs and payment bonds (§ 255.05), and a job in another state, which has its own affidavits.",
    ],
  };
}
