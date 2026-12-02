// "Import January's report before you file": the gap the cross-year-refund work left open.
//
// A double sale ordered on December 30 and cancelled on January 2 sold nothing, and refunded.ts already says so
// once the January refund is in the books: service.ts reads refunds dated after the year on the year's orders.
// But a seller who files from the December report alone has no January refund in the books yet, so that
// order still reads as a sale with no item linked, and the worksheet names it among the sales that "may have
// sold" stock still counted in line 41. Nothing in the books can tell the difference, so the worksheet says
// when the gap is possible: the year is over, a platform has orders in December, and that platform's rows
// stop on or before December 31.
//
// Direct sales are left out (they are typed in one at a time, not imported from a report). The figures do not
// change either way: the books are on the cash method, so the order stays in this year's line 1 and the
// refund goes to next year's line 2. Only the "missing item" flag moves.

import { PLATFORM_LABELS, type SaleChannel } from "@shared/enums";

export interface PlatformYearEnd {
  platform: string;
  /** Orders on this platform dated December 1 to 31 of the year. */
  decemberOrders: number;
  /** The latest date of any sale row (order or refund) from this platform, in any year. */
  lastDate: string;
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const longDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${MONTHS[(m ?? 1) - 1]} ${d}, ${y}`;
};

/**
 * Warnings for the platforms whose January refunds the books cannot see yet. `today` is YYYY-MM-DD; nothing is
 * said while the year is still running (its last report is not out yet, which is no gap).
 */
export function yearEndRefundWarnings(
  year: number,
  platforms: PlatformYearEnd[],
  today: string,
): string[] {
  const yearEnd = `${year}-12-31`;
  if (today <= yearEnd) return [];
  const next = year + 1;
  return platforms
    .filter((p) => p.platform !== "direct" && p.decemberOrders > 0 && p.lastDate <= yearEnd)
    .sort((a, b) => a.platform.localeCompare(b.platform))
    .map((p) => {
      const name = PLATFORM_LABELS[p.platform as SaleChannel] ?? p.platform;
      const orders = p.decemberOrders === 1 ? "1 order" : `${p.decemberOrders} orders`;
      return `Your ${name} rows stop on ${longDate(p.lastDate)}, and ${orders} on ${name} ${p.decemberOrders === 1 ? "is" : "are"} from December ${year}. An order cancelled and refunded in January ${next} still reads as a sale here, with no item linked, until the refund is in your books. Import ${name}'s report for January ${next} before you file. The totals stay the same (the refund belongs on ${next}'s line 2), but the list of sales missing an item will be right.`;
    });
}
