// Orders refunded in full: nothing was sold, so nothing left stock and no cost is missing.
//
// The case it exists for is the crosslister's double sale: one item listed on three platforms sells on two of
// them within the hour, and the second order is cancelled with the buyer's money sent back. That order and its
// refund both land in the books (the platform's report lists the payment and the refund, and box 1a of its
// 1099-K counts the payment before the refund), but no item can be linked to it, because the item went to the
// other buyer. Without this, the P&L counts it as an order without a cost and the Schedule C worksheet names
// it among the sales that "may have sold" something still counted in line 41.
//
// A refund belongs to an order when both come from the same platform and carry the same order id from the
// report. An order is refunded in full when its refunds in the period add up to at least what the buyer paid
// for the item and its shipping. Sales tax is left out of that comparison: some reports put it in the refund
// and some do not, and a refund at or above item and shipping has given back the sale either way.
//
// A refund dated after the period's end counts too (service.ts loads the later refunds on the period's
// orders, `laterRefunds` below): an order placed on December 30 and cancelled on January 2 sold nothing, so
// its year has no cost missing either. Only the flag moves. The sale stays in the year it was paid (box 1a
// of that year's 1099-K counts it, and so does Schedule C line 1) and the refund in the year it was made
// (line 2 of the next year's worksheet), because the books are kept on the cash method.

export interface RefundMatchRow {
  id: string;
  platform: string;
  kind: string;
  orderId: string | null;
  itemCents: number;
  shippingChargedCents: number;
  refundCents: number;
}

/**
 * The ids of the order rows whose refunds cover their item and shipping in full: the refunds in `rows`, plus
 * `laterRefunds`, refunds dated after the period that are matched but never returned or counted.
 */
export function fullyRefundedOrderIds(
  rows: RefundMatchRow[],
  laterRefunds: RefundMatchRow[] = [],
): Set<string> {
  const refunded = new Map<string, number>();
  const key = (r: RefundMatchRow) => `${r.platform}\u0000${r.orderId}`;
  for (const r of [...rows, ...laterRefunds]) {
    if (r.kind !== "refund" || !r.orderId) continue;
    refunded.set(key(r), (refunded.get(key(r)) ?? 0) + r.refundCents);
  }
  const out = new Set<string>();
  for (const r of rows) {
    if (r.kind === "refund" || !r.orderId) continue;
    const paid = r.itemCents + r.shippingChargedCents;
    if (paid > 0 && (refunded.get(key(r)) ?? 0) >= paid) out.add(r.id);
  }
  return out;
}
