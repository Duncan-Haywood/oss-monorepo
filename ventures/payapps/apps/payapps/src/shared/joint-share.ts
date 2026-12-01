/**
 * A joint check's supplier share as a QuickBooks bill payment (docs/QUICKBOOKS.md, "Joint checks").
 *
 * The GC's whole joint check is recorded as received on the pay application's invoice, since the GC
 * paid all of it. The supplier's share then left the company: endorsed over, or deposited and paid
 * on. In QuickBooks that is a bill payment to the supplier for the share, applied to the supplier's
 * open bills, so the books show the supplier paid and the cash kept is what is left. These rules
 * are pure: which vendor matches the name on the check, which bills to offer, and how the share is
 * spread over the bills picked.
 */

import { vendorKey } from "./sub-certificates";

export interface ShareBill {
  id: string;
  balanceCents: number;
  txnDate?: string;
  docNumber?: string;
}

export interface ShareVendor {
  id: string;
  displayName: string;
}

// One vendor key for the whole app: the certificate check, the vendor merge and the waiver list
// match names the same way, so a supplier matched on a joint check is the one those pages show. A
// copy here had drifted: it stripped "co" anywhere in a name ("Co-Op Supply" matched "Op Supply").
export { vendorKey };

/**
 * The vendor whose name is the supplier named on the check, ignoring case, punctuation and suffixes
 * such as "Inc." or "LLC". Null when none, or when two vendors match (the user picks).
 */
export function matchVendor<V extends ShareVendor>(payee: string, vendors: V[]): V | null {
  const key = vendorKey(payee);
  if (!key) return null;
  const hits = vendors.filter((v) => vendorKey(v.displayName) === key);
  return hits.length === 1 ? (hits[0] ?? null) : null;
}

const oldestFirst = (a: ShareBill, b: ShareBill) =>
  (a.txnDate ?? "").localeCompare(b.txnDate ?? "") ||
  a.id.localeCompare(b.id, "en", { numeric: true });

/** The bills to tick by default: the oldest open bills until their balances cover the share. */
export function suggestBills(shareCents: number, bills: ShareBill[]): string[] {
  const out: string[] = [];
  let left = shareCents;
  for (const b of [...bills].sort(oldestFirst)) {
    if (left <= 0) break;
    if (b.balanceCents <= 0) continue;
    out.push(b.id);
    left -= b.balanceCents;
  }
  return out;
}

export type ShareAllocation =
  | { ok: true; applyTo: { billId: string; amountCents: number }[] }
  | { ok: false; problem: string };

/**
 * Spreads the share over the picked bills, oldest first, each up to its open balance. Refused when
 * nothing is picked, a picked id is not one of the supplier's open bills, the picked bills owe
 * less than the share (the rest would sit in QuickBooks as an unapplied prepayment), or a picked
 * bill would get nothing (the share is used up on older ones).
 */
export function allocateJointShare(
  shareCents: number,
  open: ShareBill[],
  pickedIds: string[],
  fmt: (cents: number) => string,
): ShareAllocation {
  if (!Number.isSafeInteger(shareCents) || shareCents <= 0) {
    return { ok: false, problem: "This payment has no supplier share to send." };
  }
  if (pickedIds.length === 0) {
    return { ok: false, problem: "Pick the supplier's bill (or bills) the share paid." };
  }
  if (new Set(pickedIds).size !== pickedIds.length) {
    return { ok: false, problem: "A bill is picked twice." };
  }
  const byId = new Map(open.map((b) => [b.id, b]));
  const picked: ShareBill[] = [];
  for (const id of pickedIds) {
    const b = byId.get(id);
    if (!b || b.balanceCents <= 0) {
      return {
        ok: false,
        problem:
          "A picked bill is no longer open for this supplier in QuickBooks. Reload and pick again.",
      };
    }
    picked.push(b);
  }
  const owed = picked.reduce((s, b) => s + b.balanceCents, 0);
  if (owed < shareCents) {
    return {
      ok: false,
      problem: `The bills picked have ${fmt(owed)} open; the supplier's share is ${fmt(shareCents)}. Pick more bills, or enter the supplier's bill for the rest in QuickBooks first.`,
    };
  }
  const applyTo: { billId: string; amountCents: number }[] = [];
  let left = shareCents;
  for (const b of picked.sort(oldestFirst)) {
    if (left === 0) {
      return {
        ok: false,
        problem: `Bill ${b.docNumber ?? b.id} is not needed: the older bills picked already take the whole share. Untick it.`,
      };
    }
    const take = Math.min(left, b.balanceCents);
    applyTo.push({ billId: b.id, amountCents: take });
    left -= take;
  }
  return { ok: true, applyTo };
}
