// Editing a purchase order or subcontract on the job-cost page (ROADMAP "Estimates, part 2, suppliers'
// quotes to purchase orders", Not done: "the PO number a person gives the order once placed"). A won
// estimate makes each supplier's order with the reference "Quote on EST-0007"; once the order is
// placed the buyer types the supplier's PO number over it, fixes the supplier's name, adds a note,
// or enters a change order's new total. Pure: builds the PATCH body the API already takes
// (`updateJobCostCommitmentSchema`), sending only what changed.
import type { JobCostCommitmentDto } from "@shared/api/types";
import { parseDollarsToCents } from "@shared/money";

export interface CommitmentDraft {
  id: string;
  amount: string;
  reference: string;
  vendor: string;
  description: string;
}

export interface CommitmentPatch {
  amountCents?: number;
  reference?: string | null;
  vendor?: string;
  description?: string | null;
}

/** Same caps as the API (`commitmentFields` in src/shared/api/schemas.ts). */
export const MAX_COMMITMENT_REFERENCE = 100;
export const MAX_COMMITMENT_VENDOR = 200;
export const MAX_COMMITMENT_DESCRIPTION = 300;

export function commitmentDraft(c: JobCostCommitmentDto): CommitmentDraft {
  return {
    id: c.id,
    amount: (c.amountCents / 100).toFixed(2),
    reference: c.reference ?? "",
    vendor: c.vendor,
    description: c.description ?? "",
  };
}

const blank = (s: string) => {
  const t = s.trim();
  return t === "" ? null : t;
};

/**
 * The fields of `draft` that differ from `c`, or an Error a person can act on. An empty patch means
 * nothing changed (the caller just closes the editor).
 */
export function commitmentPatch(c: JobCostCommitmentDto, draft: CommitmentDraft): CommitmentPatch {
  const patch: CommitmentPatch = {};
  const amountCents = parseDollarsToCents(draft.amount);
  if (amountCents === null || amountCents <= 0) throw new Error("Enter the committed amount");
  if (amountCents !== c.amountCents) patch.amountCents = amountCents;

  const vendor = draft.vendor.trim();
  if (!vendor) throw new Error("Enter the vendor or subcontractor");
  if (vendor.length > MAX_COMMITMENT_VENDOR)
    throw new Error(`Keep the vendor to ${MAX_COMMITMENT_VENDOR} characters`);
  if (vendor !== c.vendor) patch.vendor = vendor;

  const reference = blank(draft.reference);
  if (reference !== null && reference.length > MAX_COMMITMENT_REFERENCE)
    throw new Error(`Keep the PO or subcontract number to ${MAX_COMMITMENT_REFERENCE} characters`);
  if (reference !== (c.reference ?? null)) patch.reference = reference;

  const description = blank(draft.description);
  if (description !== null && description.length > MAX_COMMITMENT_DESCRIPTION)
    throw new Error(`Keep the note to ${MAX_COMMITMENT_DESCRIPTION} characters`);
  if (description !== (c.description ?? null)) patch.description = description;

  return patch;
}

/** True for an order a won estimate made and nobody has numbered yet ("Quote on EST-0007"). */
export const awaitingPoNumber = (c: JobCostCommitmentDto) =>
  c.kind === "purchase_order" && /^Quote on EST-/.test(c.reference ?? "");
