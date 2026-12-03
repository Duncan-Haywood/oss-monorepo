// Year-end 1099-NEC worksheet: what the company paid each lower-tier sub in a calendar year, read
// from the costs on its jobs' job-cost pages, one row per company (`vendorKey`: "Ace Drywall, Inc."
// and "Ace Drywall LLC" are one sub), with the subs at or over the IRS reporting threshold for that
// year marked. Services/payapps/form-1099.ts reads the sums; the Subs and suppliers page shows the
// list and downloads it as CSV for the accountant or the 1099 filing service. Pure: no I/O.
//
// What it does not know, and the page says: whether a sub is a corporation (most payments to one
// need no 1099-NEC), which costs were paid by card or a payment app (reported on a 1099-K instead),
// and when a cost was paid (a cost carries the date it was incurred; a 1099 counts the date paid).
// It is a worksheet to check, not the filing.
import { formulaSafe } from "./csv-safe";
import { centsToDecimal, formatCents } from "./money";
import { vendorKey } from "./sub-certificates";

/** The earliest calendar year the worksheet is offered for. */
export const FORM_1099_FIRST_YEAR = 2020;

/**
 * The 1099-NEC reporting threshold for payments made in `year`, in cents: $600 through 2025, and
 * $2,000 for payments made after 2025 (One Big Beautiful Bill Act, section 70433, amending IRC
 * 6041(a)), adjusted for inflation from 2027 (`indexed`: the IRS publishes the figure; until we
 * add it, $2,000 is shown with a note to check it).
 */
export function form1099Threshold(year: number): { cents: number; indexed: boolean } {
  if (year <= 2025) return { cents: 60_000, indexed: false };
  return { cents: 200_000, indexed: year >= 2027 };
}

/**
 * The day 1099-NECs for payments in `year` are due to recipients and the IRS: January 31 of the next
 * year, or the Monday after when it falls on a weekend (IRC 7503). YYYY-MM-DD.
 */
export function form1099DueDate(year: number): string {
  const d = new Date(Date.UTC(year + 1, 0, 31));
  const dow = d.getUTCDay();
  if (dow === 6) d.setUTCDate(d.getUTCDate() + 2);
  else if (dow === 0) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** The calendar years to offer: from the first year with a cost (or this year) to this year. */
export function form1099Years(today: string, firstCostOn: string | null): number[] {
  const now = Number(today.slice(0, 4));
  const first = Math.max(
    FORM_1099_FIRST_YEAR,
    Math.min(now, firstCostOn ? Number(firstCostOn.slice(0, 4)) : now),
  );
  const years: number[] = [];
  for (let y = now; y >= first; y--) years.push(y);
  return years;
}

/**
 * The year the page opens on: last year in January and February (filing season, when the 1099s for
 * last year are being prepared), otherwise this year.
 */
export function form1099DefaultYear(today: string): number {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  return month <= 2 ? year - 1 : year;
}

/** One exact vendor spelling's costs in the year, summed by kind. */
export interface Form1099Sum {
  vendor: string;
  /** Subcontract costs (the category a sub's invoice is entered under), credits netted. */
  subcontractCents: number;
  /** Every other category (material, equipment, labor, other): shown, never counted. */
  otherCents: number;
  /** Cost entries summed. */
  costs: number;
  /** Job ids the costs are on. */
  projectIds: string[];
}

export interface Form1099Row {
  key: string;
  /** The spelling on the most cost entries, then A to Z. */
  name: string;
  /** Other spellings saved for the same company. */
  alsoSavedAs: string[];
  subcontractCents: number;
  otherCents: number;
  costs: number;
  jobs: number;
  /** Subcontract costs at or over the year's threshold. */
  overThreshold: boolean;
}

export interface Form1099Sheet {
  year: number;
  thresholdCents: number;
  /** True from 2027, when the IRS adjusts the threshold for inflation. */
  thresholdIndexed: boolean;
  dueDate: string;
  /** Every sub with subcontract costs in the year, the most paid first. */
  rows: Form1099Row[];
  overThreshold: number;
  /** Subcontract costs with no vendor typed, which no row can show. */
  unnamedSubcontractCents: number;
}

/** The worksheet for `year` from the per-spelling sums of that year's costs. */
export function form1099Sheet(
  year: number,
  sums: readonly Form1099Sum[],
  unnamedSubcontractCents = 0,
): Form1099Sheet {
  const threshold = form1099Threshold(year);
  const byKey = new Map<string, Form1099Sum[]>();
  for (const s of sums) {
    const name = s.vendor.trim().replace(/\s+/g, " ");
    if (!name) continue;
    const k = vendorKey(name) || name.toLowerCase();
    const list = byKey.get(k);
    const tidy = { ...s, vendor: name };
    if (list) list.push(tidy);
    else byKey.set(k, [tidy]);
  }
  const rows: Form1099Row[] = [];
  for (const [key, list] of byKey) {
    const subcontractCents = list.reduce((n, s) => n + s.subcontractCents, 0);
    if (subcontractCents <= 0) continue;
    const bySpelling = new Map<string, number>();
    for (const s of list) bySpelling.set(s.vendor, (bySpelling.get(s.vendor) ?? 0) + s.costs);
    const spellings = [...bySpelling].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "en"));
    rows.push({
      key,
      name: spellings[0]?.[0] ?? "",
      alsoSavedAs: spellings.slice(1).map(([n]) => n),
      subcontractCents,
      otherCents: list.reduce((n, s) => n + s.otherCents, 0),
      costs: list.reduce((n, s) => n + s.costs, 0),
      jobs: new Set(list.flatMap((s) => s.projectIds)).size,
      overThreshold: subcontractCents >= threshold.cents,
    });
  }
  rows.sort(
    (a, b) => b.subcontractCents - a.subcontractCents || a.name.localeCompare(b.name, "en"),
  );
  return {
    year,
    thresholdCents: threshold.cents,
    thresholdIndexed: threshold.indexed,
    dueDate: form1099DueDate(year),
    rows,
    overThreshold: rows.filter((r) => r.overThreshold).length,
    unnamedSubcontractCents: Math.max(0, unnamedSubcontractCents),
  };
}

const cell = (s: string) => {
  const safe = formulaSafe(s);
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/**
 * The worksheet as CSV for a spreadsheet, an accountant or a 1099 filing service's import: one row
 * per sub, the amount as a plain decimal. The tax ID and address columns are left for the W-9s:
 * PayApps never stores a tax ID.
 */
export function form1099Csv(sheet: Form1099Sheet): string {
  const head = [
    "Sub",
    "Also saved as",
    `Subcontract costs ${sheet.year}`,
    `At or over ${formatCents(sheet.thresholdCents).replace(/\.00$/, "")}`,
    "Other costs (not counted)",
    "Cost entries",
    "Jobs",
    "TIN (from the W-9)",
    "Address (from the W-9)",
    "Corporation? (from the W-9)",
  ];
  const lines = [head.map(cell).join(",")];
  for (const r of sheet.rows) {
    lines.push(
      [
        r.name,
        r.alsoSavedAs.join("; "),
        centsToDecimal(r.subcontractCents),
        r.overThreshold ? "yes" : "no",
        centsToDecimal(r.otherCents),
        String(r.costs),
        String(r.jobs),
        "",
        "",
        "",
      ]
        .map(cell)
        .join(","),
    );
  }
  return `${lines.join("\r\n")}\r\n`;
}
