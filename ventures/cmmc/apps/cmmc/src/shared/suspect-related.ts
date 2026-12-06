// The receiving-log rows and NCRs that came in with a suspect item: the same purchase order from the same
// supplier, and the NCRs those receipts name or that mention the suspect lot. When a lot is suspect, the
// shop's next question is where else those pieces went: a receipt on the same PO that was accepted in full
// may already be on the floor or shipped, and a rejected one with no NCR is a hold nobody wrote up. The
// register used to show the PO as text only, so that check meant opening two other tabs and searching by
// hand.
//
// Matching is deliberately plain and explainable, never fuzzy: a receipt matches on its PO (case and spaces
// ignored) and, when the suspect row names a supplier, on that supplier's name too. An NCR matches when one
// of those receipts names it, or when the suspect row has a lot of at least three characters that appears in
// the NCR's part number, job or description and the NCR's supplier is the same (or either is blank). The
// app does not decide that a matched record is affected: it lists it with the first thing to look at.
// Shared by the Worker and the SPA; everything here is pure.

export interface RelatedSuspectLike {
  supplier: string;
  poRef: string;
  lot: string;
}

export interface RelatedReceiptLike {
  id: string;
  supplierName: string;
  poRef: string;
  item: string;
  receivedOn: string;
  quantity: number;
  rejectedQty: number;
  ncrRef: string;
}

export interface RelatedNcrLike {
  id: string;
  ref: string;
  foundOn: string;
  supplier: string;
  partNumber: string;
  jobRef: string;
  description: string;
  closedOn: string | null;
}

export const RELATED_FOLLOW_UP = {
  accepted: "Accepted in full: check where these pieces went",
  rejectedNoNcr: "Pieces rejected with no NCR recorded",
  ncrOpen: "NCR still open",
} as const;
export type RelatedFollowUp = keyof typeof RELATED_FOLLOW_UP;

export interface RelatedReceipt {
  id: string;
  receivedOn: string;
  poRef: string;
  item: string;
  quantity: number;
  rejectedQty: number;
  ncrRef: string;
  followUp: RelatedFollowUp | null;
}

export interface RelatedNcr {
  id: string;
  ref: string;
  foundOn: string;
  partNumber: string;
  open: boolean;
  /** Why it matched: a receipt on the same PO names it, or it mentions the lot. */
  via: "receipt" | "lot";
}

export interface SuspectRelated {
  receipts: RelatedReceipt[];
  ncrs: RelatedNcr[];
  /** Receipts and NCRs with something still to look at. */
  followUps: number;
}

/** Shorter lots ("1", "A2") would match too much free text to mean anything. */
export const MIN_LOT_MATCH = 3;

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

function sameSupplier(a: string, b: string) {
  const x = norm(a);
  const y = norm(b);
  return x === "" || y === "" || x === y;
}

function receiptFollowUp(r: RelatedReceiptLike): RelatedFollowUp | null {
  if (r.rejectedQty <= 0) return "accepted";
  if (norm(r.ncrRef) === "") return "rejectedNoNcr";
  return null;
}

/** The receipts and NCRs that share a suspect item's PO or lot, oldest first. */
export function suspectRelated(
  s: RelatedSuspectLike,
  receipts: readonly RelatedReceiptLike[],
  ncrs: readonly RelatedNcrLike[],
): SuspectRelated {
  const po = norm(s.poRef);
  const supplier = norm(s.supplier);
  const matched =
    po === ""
      ? []
      : receipts.filter(
          (r) => norm(r.poRef) === po && (supplier === "" || norm(r.supplierName) === supplier),
        );
  const ncrRefs = new Set(matched.map((r) => norm(r.ncrRef)).filter((x) => x !== ""));
  const lot = norm(s.lot);
  const related: RelatedNcr[] = [];
  for (const n of ncrs) {
    let via: RelatedNcr["via"] | null = null;
    if (ncrRefs.has(norm(n.ref))) via = "receipt";
    else if (
      lot.length >= MIN_LOT_MATCH &&
      sameSupplier(n.supplier, s.supplier) &&
      [n.partNumber, n.jobRef, n.description].some((t) => norm(t).includes(lot))
    )
      via = "lot";
    if (via)
      related.push({
        id: n.id,
        ref: n.ref,
        foundOn: n.foundOn,
        partNumber: n.partNumber,
        open: n.closedOn === null,
        via,
      });
  }
  const out: RelatedReceipt[] = matched.map((r) => ({
    id: r.id,
    receivedOn: r.receivedOn,
    poRef: r.poRef,
    item: r.item,
    quantity: r.quantity,
    rejectedQty: r.rejectedQty,
    ncrRef: r.ncrRef,
    followUp: receiptFollowUp(r),
  }));
  out.sort((a, b) => a.receivedOn.localeCompare(b.receivedOn));
  related.sort((a, b) => a.foundOn.localeCompare(b.foundOn) || a.ref.localeCompare(b.ref));
  return {
    receipts: out,
    ncrs: related,
    followUps: out.filter((r) => r.followUp !== null).length + related.filter((n) => n.open).length,
  };
}

/** One line for the register's row, e.g. "2 receipts on this PO (1 accepted in full); NCR-004 open". */
export function relatedLine(r: SuspectRelated): string {
  const parts: string[] = [];
  if (r.receipts.length) {
    const accepted = r.receipts.filter((x) => x.followUp === "accepted").length;
    const noNcr = r.receipts.filter((x) => x.followUp === "rejectedNoNcr").length;
    const notes = [
      accepted ? `${accepted} accepted in full` : "",
      noNcr ? `${noNcr} rejected with no NCR` : "",
    ].filter(Boolean);
    parts.push(
      `${r.receipts.length} receipt${r.receipts.length === 1 ? "" : "s"} on this PO` +
        (notes.length ? ` (${notes.join(", ")})` : ""),
    );
  }
  for (const n of r.ncrs) parts.push(`${n.ref} ${n.open ? "open" : "closed"}`);
  return parts.join("; ");
}
