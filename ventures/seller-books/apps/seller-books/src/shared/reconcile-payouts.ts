// Check the marketplace deposits on a bank statement against what the books say each platform should have
// paid out. Pure function: the route feeds it the statement's money-in rows and the P&L cells for the
// statement's months.
//
// Why: a month whose report was never imported is invisible in the books' own totals, but its payouts are
// still on the bank statement. A platform's deposits running ahead of the books means sales are missing
// (or a deposit was matched wrongly); the books running ahead means money is still on the platform, went to
// another account, or the same report was imported twice.
//
// Expected payout = revenue (item sales + shipping buyers paid − refunds) − marketplace fees − postage, the
// amounts the platforms take out of the balance before paying out. Sales tax the platform collected never
// reaches the seller and is left out. Charges billed to a card instead of the balance (some platforms bill
// postage or subscriptions that way) make the books' expected figure too low; the finding says so.
//
// Deposits are matched to a platform by its name in the statement's description. The descriptor text each
// platform's payouts carry was not checked against a real statement, so matching is deliberately simple
// (a word starting with the name, case ignored) and every match is listed for the seller to check and exclude.
// Nothing here is tax or accounting advice.

export interface PayoutDeposit {
  line: number;
  date: string; // YYYY-MM-DD
  description: string;
  amountCents: number; // money in, positive
}

export interface PayoutBooksCell {
  platform: string;
  month: string; // YYYY-MM
  orders: number;
  revenueCents: number;
  feesCents: number;
  postageCents: number;
}

export interface ReconcilePayoutsInput {
  /** The statement's first and last dates (over every row, money in or out). */
  from: string;
  to: string;
  deposits: PayoutDeposit[];
  books: PayoutBooksCell[];
  /** Statement lines the seller said are not payouts. */
  exclude?: number[];
  platforms: readonly string[];
  labels: Record<string, string>;
}

export interface PayoutMonth {
  month: string;
  orders: number;
  expectedCents: number;
  depositsCents: number;
  /** Expected minus deposited, summed from the statement's first month to this one. */
  runningGapCents: number;
}

export type PayoutStatus =
  | "matches"
  | "books_ahead"
  | "deposits_ahead"
  | "no_deposits"
  | "no_books";

export interface PayoutPlatform {
  platform: string;
  label: string;
  expectedCents: number;
  depositsCents: number;
  depositCount: number;
  /** Expected minus deposited over the statement's months: positive means the books expect more. */
  gapCents: number;
  status: PayoutStatus;
  months: PayoutMonth[];
}

export interface MatchedDeposit extends PayoutDeposit {
  platform: string | null;
  excluded: boolean;
}

/**
 * One month of Zelle money in against the sales typed in as made off the marketplaces ("direct"). Zelle
 * moves money bank to bank and sends no sales report and, by its own FAQ, no Form 1099-K, so a sale paid
 * by Zelle is in the books only if the seller typed it in. Direct sales also hold cash sales, so typed-in
 * sales above the Zelle total prove nothing; Zelle money above them is what may be missing.
 */
export interface ZelleMonth {
  month: string;
  zelleCents: number;
  zelleCount: number;
  /** What buyers paid on the direct sales dated that month (sales and shipping, less refunds). */
  directSalesCents: number;
  /** Zelle money in above the direct sales typed in, never below zero. */
  uncoveredCents: number;
}

export interface ZelleCheck {
  zelleCents: number;
  zelleCount: number;
  directSalesCents: number;
  uncoveredCents: number;
  months: ZelleMonth[];
}

export interface ReconcilePayoutsResult {
  from: string;
  to: string;
  months: string[];
  platforms: PayoutPlatform[];
  deposits: MatchedDeposit[];
  otherDepositsCents: number;
  /** Null when no counted deposit is a Zelle payment. */
  zelle: ZelleCheck | null;
  findings: string[];
  disclaimer: string;
}

export const PAYOUT_DISCLAIMER =
  "A comparison of the deposits on your statement with the payouts your books expect, to find reports not imported yet. Deposits are matched by the platform's name in the description: check the list. It is not tax or accounting advice.";

const usd = (cents: number) => {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}$${Math.floor(abs / 100).toLocaleString("en-US")}.${String(abs % 100).padStart(2, "0")}`;
};

/**
 * The platform whose name starts a word of a deposit's description ("EBAY COMMERCE", "Etsy, Inc.",
 * "AMAZON.COM", "TikTokShop"), or null. A word that only contains the name ("Betsy") does not match, and
 * two platforms on one line match neither.
 */
export function matchPlatform(description: string, platforms: readonly string[]): string | null {
  const single = description
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);
  // Two-word names ("CASH APP", "PAY PAL") also match as one word.
  const words = [...single, ...single.slice(1).map((w, i) => `${single[i]}${w}`)];
  // "other" (another marketplace, typed by the seller) names no payer a bank line would carry.
  let hits = platforms.filter(
    (p) => p !== "other" && words.some((w) => w.startsWith(p.toLowerCase())),
  );
  // Cash App is run by Square's parent, and its bank lines can read "SQUARE INC * CASH APP": Cash App wins.
  if (hits.includes("cashapp")) hits = hits.filter((p) => p !== "square");
  return hits.length === 1 ? (hits[0] as string) : null;
}

/** Every YYYY-MM from the month of `from` to the month of `to`. */
export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7));
  const endY = Number(to.slice(0, 4));
  const endM = Number(to.slice(5, 7));
  while (y < endY || (y === endY && m <= endM)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
    if (out.length > 120) break;
  }
  return out;
}

/** A gap is worth a finding above $25 and above 15% of what the books expect (a few days' payouts held). */
export function gapThreshold(expectedCents: number) {
  return Math.max(2500, Math.round(Math.abs(expectedCents) * 0.15));
}

/** A bank line for money received by Zelle ("ZELLE FROM J SMITH", "Zelle payment from ...", "ZELLE CREDIT"). */
export function isZelle(description: string): boolean {
  return /(^|[^a-z])zelle([^a-z]|$)/i.test(description);
}

/** Zelle deposits that name no platform, month by month, against the direct sales the books hold. */
export function zelleCheck(
  months: readonly string[],
  deposits: readonly MatchedDeposit[],
  books: readonly PayoutBooksCell[],
): ZelleCheck | null {
  const zelle = deposits.filter((d) => !d.platform && !d.excluded && isZelle(d.description));
  if (zelle.length === 0) return null;
  const rows: ZelleMonth[] = months.map((month) => {
    const inMonth = zelle.filter((d) => d.date.slice(0, 7) === month);
    const zelleCents = inMonth.reduce((s, d) => s + d.amountCents, 0);
    const directSalesCents = books
      .filter((b) => b.platform === "direct" && b.month === month)
      .reduce((s, b) => s + b.revenueCents, 0);
    return {
      month,
      zelleCents,
      zelleCount: inMonth.length,
      directSalesCents,
      uncoveredCents: Math.max(0, zelleCents - directSalesCents),
    };
  });
  const sum = (k: "zelleCents" | "zelleCount" | "directSalesCents" | "uncoveredCents") =>
    rows.reduce((s, r) => s + r[k], 0);
  return {
    zelleCents: sum("zelleCents"),
    zelleCount: sum("zelleCount"),
    directSalesCents: sum("directSalesCents"),
    uncoveredCents: sum("uncoveredCents"),
    months: rows,
  };
}

// Names that also show up on money in that is not a payout: a refund of a purchase, a personal transfer.
const MIXED_USE: Record<string, string> = {
  amazon: "a refund of something you bought on Amazon",
  paypal: "a personal PayPal transfer or a refund",
  venmo: "money from friends or family cashed out from Venmo",
  cashapp: "money from friends or family cashed out from Cash App",
  square: "a refund from a shop that takes Square",
  shopify: "a refund of a Shopify subscription or app charge",
};

export function reconcilePayouts(input: ReconcilePayoutsInput): ReconcilePayoutsResult {
  const months = monthsBetween(input.from, input.to);
  const inWindow = new Set(months);
  const excluded = new Set(input.exclude ?? []);
  const deposits: MatchedDeposit[] = input.deposits.map((d) => ({
    ...d,
    platform: matchPlatform(d.description, input.platforms),
    excluded: excluded.has(d.line),
  }));
  const counted = deposits.filter((d) => d.platform && !d.excluded);
  const otherDepositsCents = deposits
    .filter((d) => !d.platform && !d.excluded)
    .reduce((s, d) => s + d.amountCents, 0);

  const books = input.books.filter((b) => inWindow.has(b.month));
  const seen = new Set<string>([
    ...counted.map((d) => d.platform as string),
    ...books.filter((b) => b.orders > 0 || b.revenueCents !== 0).map((b) => b.platform),
  ]);
  const findings: string[] = [];
  const platforms: PayoutPlatform[] = [];

  for (const p of input.platforms) {
    if (!seen.has(p)) continue;
    const label = input.labels[p] ?? p;
    let running = 0;
    const rows: PayoutMonth[] = months.map((month) => {
      const cells = books.filter((b) => b.platform === p && b.month === month);
      const expectedCents = cells.reduce(
        (s, c) => s + c.revenueCents - c.feesCents - c.postageCents,
        0,
      );
      const orders = cells.reduce((s, c) => s + c.orders, 0);
      const depositsCents = counted
        .filter((d) => d.platform === p && d.date.slice(0, 7) === month)
        .reduce((s, d) => s + d.amountCents, 0);
      running += expectedCents - depositsCents;
      return { month, orders, expectedCents, depositsCents, runningGapCents: running };
    });
    const expectedCents = rows.reduce((s, r) => s + r.expectedCents, 0);
    const depositsCents = rows.reduce((s, r) => s + r.depositsCents, 0);
    const depositCount = counted.filter((d) => d.platform === p).length;
    const gapCents = expectedCents - depositsCents;
    const threshold = gapThreshold(expectedCents);
    let status: PayoutStatus;
    if (depositCount === 0) status = "no_deposits";
    else if (rows.every((r) => r.orders === 0 && r.expectedCents === 0)) status = "no_books";
    else if (Math.abs(gapCents) <= threshold) status = "matches";
    else status = gapCents > 0 ? "books_ahead" : "deposits_ahead";
    platforms.push({
      platform: p,
      label,
      expectedCents,
      depositsCents,
      depositCount,
      gapCents,
      status,
      months: rows,
    });

    if (status === "no_deposits") {
      if (expectedCents > 2500)
        findings.push(
          `${label}: the books expect ${usd(expectedCents)} in payouts over these months and no deposit on this statement names ${label}. The payouts may go to another account, or still sit on ${label}.`,
        );
      continue;
    }
    if (status === "no_books") {
      findings.push(
        `${label}: ${depositCount} deposit(s) of ${usd(depositsCents)} and no ${label} sales in the books for these months. Import ${label}'s report for this period.`,
      );
      continue;
    }
    // A month with deposits but no sales in it or the month before: that month's report is likely missing.
    rows.forEach((r, i) => {
      const prev = i > 0 ? rows[i - 1] : null;
      if (
        r.depositsCents > 2500 &&
        r.orders === 0 &&
        r.expectedCents === 0 &&
        (prev == null || (prev.orders === 0 && prev.expectedCents === 0))
      )
        findings.push(
          `${label}, ${r.month}: ${usd(r.depositsCents)} deposited and no ${label} sales in the books that month${prev ? " or the month before" : ""}. Import that month's report.`,
        );
    });
    if (status === "deposits_ahead")
      findings.push(
        `${label}: ${usd(-gapCents)} more deposited than the books expect (${usd(depositsCents)} against ${usd(expectedCents)}). Usual causes: a month or a second account not imported yet, a payout of a balance from before the statement, or a deposit that is not a payout (exclude it below).`,
      );
    else if (status === "books_ahead")
      findings.push(
        `${label}: the books expect ${usd(gapCents)} more than was deposited (${usd(expectedCents)} against ${usd(depositsCents)}). Usual causes: money still on ${label} at the statement's end, payouts to another account, the same report imported twice, or charges billed to a card rather than taken from the balance.`,
      );
    else
      findings.push(
        `${label}: deposits of ${usd(depositsCents)} are within ${usd(threshold)} of the ${usd(expectedCents)} the books expect.`,
      );
    const mixed = MIXED_USE[p];
    if (mixed && depositCount > 0)
      findings.push(
        `${label} deposits can include ${mixed}. Check the ${label} lines in the list and exclude any that are not payouts.`,
      );
  }

  if (platforms.length === 0)
    findings.push(
      "No deposit names a platform and the books have no sales in these months. Choose the statement of the account your payouts go to.",
    );
  if (otherDepositsCents > 0)
    findings.push(
      `${usd(otherDepositsCents)} of other money in names no platform. If some of it is sales (Zelle, cash deposited), make sure those sales are entered as sales made off the marketplaces.`,
    );
  const zelle = zelleCheck(months, deposits, books);
  // Under a dollar is rounding or a test payment, not a sale.
  for (const m of zelle?.months ?? []) {
    if (m.uncoveredCents < 100) continue;
    findings.push(
      `Zelle, ${m.month}: ${usd(m.zelleCents)} came in by Zelle (${m.zelleCount} payment${m.zelleCount === 1 ? "" : "s"}) and ${usd(m.directSalesCents)} of sales made off the marketplaces is typed in for that month, so up to ${usd(m.uncoveredCents)} may be sales not in the books. Zelle sends no sales report: type in the sales it paid for, and untick the Zelle lines below that were not sales (a split bill, money from family).`,
    );
  }

  return {
    from: input.from,
    to: input.to,
    months,
    platforms,
    deposits,
    otherDepositsCents,
    zelle,
    findings,
    disclaimer: PAYOUT_DISCLAIMER,
  };
}
