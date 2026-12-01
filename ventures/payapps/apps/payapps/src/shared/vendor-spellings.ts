// The company's subs and suppliers, one row per company: every spelling saved on its jobs'
// purchase orders and subcontracts, cost entries and sub certificates, and on the bid lines of its
// open (draft and sent) estimates, grouped on `vendorKey`
// (case, punctuation, "&" as "and" and suffixes such as "Inc." and a dotted "L.L.C." ignored).
// A company saved under two spellings splits its spend on the job-cost page, its lower-tier waivers
// and its certificate check in two; the Subs and suppliers page lists those first and merges them
// into one spelling (services/payapps/vendors.ts). Pure: no I/O.
import { vendorKey } from "./sub-certificates";

/** Most spellings one merge rewrites (a company is rarely saved more than a handful of ways). */
export const MAX_MERGE_SPELLINGS = 20;
/** Longest name kept, as on a commitment and a certificate. */
export const MAX_VENDOR_NAME = 200;

/** One exact spelling and where it is saved. */
export interface VendorSpellingUse {
  name: string;
  commitments: number;
  costs: number;
  certificates: number;
  /** Bid lines on open (draft and sent) estimates naming it; absent counts as 0. */
  bidLines?: number;
  /** Sum of the commitments written with this spelling. */
  committedCents: number;
  /** YYYY-MM-DD of the latest commitment or cost written with it; null when on certificates only. */
  latest: string | null;
}

export interface VendorGroup {
  key: string;
  /**
   * The spelling a merge offers to keep: the one on the most purchase orders and subcontracts (as a
   * won bid's commitments take it, `knownVendors`), then the most used anywhere, then the most
   * recent, then A to Z.
   */
  preferred: string;
  /** Every spelling, `preferred` first. */
  spellings: VendorSpellingUse[];
  commitments: number;
  costs: number;
  certificates: number;
  bidLines: number;
  committedCents: number;
}

/** Trimmed, inner runs of spaces made one: the form every saved name is compared in. */
export function tidyName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

const groupKey = (name: string) => vendorKey(name) || tidyName(name).toLowerCase();
const uses = (s: VendorSpellingUse) => s.commitments + s.costs + s.certificates + (s.bidLines ?? 0);

function bySpellingPreference(a: VendorSpellingUse, b: VendorSpellingUse): number {
  return (
    b.commitments - a.commitments ||
    uses(b) - uses(a) ||
    (b.latest ?? "").localeCompare(a.latest ?? "") ||
    a.name.localeCompare(b.name, "en")
  );
}

/**
 * The spellings grouped by company. Rows naming the same exact spelling (after `tidyName`) are
 * added together; blank names are dropped. Companies saved under two or more spellings come first,
 * then the rest; within each, the most committed first, then A to Z.
 */
export function vendorGroups(rows: readonly VendorSpellingUse[]): VendorGroup[] {
  const bySpelling = new Map<string, VendorSpellingUse>();
  for (const r of rows) {
    const name = tidyName(r.name);
    if (!name) continue;
    const had = bySpelling.get(name);
    if (!had) {
      bySpelling.set(name, { ...r, name, bidLines: r.bidLines ?? 0 });
      continue;
    }
    had.commitments += r.commitments;
    had.costs += r.costs;
    had.certificates += r.certificates;
    had.bidLines = (had.bidLines ?? 0) + (r.bidLines ?? 0);
    had.committedCents += r.committedCents;
    if ((r.latest ?? "") > (had.latest ?? "")) had.latest = r.latest;
  }
  const byKey = new Map<string, VendorSpellingUse[]>();
  for (const s of bySpelling.values()) {
    const k = groupKey(s.name);
    const list = byKey.get(k);
    if (list) list.push(s);
    else byKey.set(k, [s]);
  }
  const groups: VendorGroup[] = [];
  for (const [key, list] of byKey) {
    list.sort(bySpellingPreference);
    groups.push({
      key,
      preferred: list[0]?.name ?? "",
      spellings: list,
      commitments: list.reduce((n, s) => n + s.commitments, 0),
      costs: list.reduce((n, s) => n + s.costs, 0),
      certificates: list.reduce((n, s) => n + s.certificates, 0),
      bidLines: list.reduce((n, s) => n + (s.bidLines ?? 0), 0),
      committedCents: list.reduce((n, s) => n + s.committedCents, 0),
    });
  }
  return groups.sort(
    (a, b) =>
      Number(b.spellings.length > 1) - Number(a.spellings.length > 1) ||
      b.committedCents - a.committedCents ||
      a.preferred.localeCompare(b.preferred, "en"),
  );
}

export interface MergePlan {
  /** The spellings to rewrite (tidied, unique, `into` left out). */
  from: string[];
  into: string;
  /** True when a spelling names a different company from `into` by `vendorKey`. */
  crossesCompanies: boolean;
}

/**
 * Checks a merge before it is written: `into` is the spelling kept, `from` the ones rewritten to it.
 * An error message when there is nothing to do or the input is out of bounds, else the plan. A merge
 * across companies (a typo such as "Fergusen" into "Ferguson") is allowed, but only when asked for
 * with `allowOtherCompany`, so a slip of the hand cannot fold "ABC Supply West" into "ABC Supply".
 */
export function planMerge(
  from: readonly string[],
  into: string,
  allowOtherCompany = false,
): MergePlan | { error: string } {
  const target = tidyName(into);
  if (!target) return { error: "Enter the spelling to keep" };
  if (target.length > MAX_VENDOR_NAME)
    return { error: `A name is at most ${MAX_VENDOR_NAME} characters` };
  const names = [...new Set(from.map(tidyName).filter((n) => n && n !== target))];
  if (names.length === 0) return { error: "Pick at least one other spelling to merge" };
  if (names.length > MAX_MERGE_SPELLINGS)
    return { error: `Merge at most ${MAX_MERGE_SPELLINGS} spellings at a time` };
  const key = groupKey(target);
  const crossesCompanies = names.some((n) => groupKey(n) !== key);
  if (crossesCompanies && !allowOtherCompany) {
    return {
      error:
        "Those names read as different companies; tick “they are the same company” to merge them anyway",
    };
  }
  return { from: names, into: target, crossesCompanies };
}
