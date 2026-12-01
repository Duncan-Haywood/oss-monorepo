// A reseller's own sourcing sheet (one row per purchase) -> inventory items. Pure: no DB.
//
// Sellers keep these in a spreadsheet long before they find a books app: item, SKU, quantity, what they
// paid and when. Typing hundreds of rows in by hand is where onboarding stalls, so this reads the sheet
// saved as CSV. Columns are matched by name, as for the marketplace reports (parse.ts); the names are the
// ones in ventures/reseller-books/inventory.mjs in the public repository, which reads the same sheets.
//
// Rules:
// - A row needs a purchase date, a cost (per unit or for the row) and an item name or SKU.
// - Quantity N makes N items. A row total is split evenly; leftover cents go to the first items, so the
//   items always add back up to the row total (the same rule as a lot, services/books/lots.ts).
// - A cost is never guessed: a blank or unreadable cost skips the row with its line number.
// - A status saying the item was kept, donated, lost or thrown away imports it as taken for personal use
//   or written off, with the date it left from a "date removed" column. Without that date the row is
//   skipped, because Schedule C Part III needs to know which year it left.
// - A "date sold" column is not used: sales come from the marketplace reports, which link to items by SKU.
// - An expected price column ("expected price", "list price", "asking price") is read onto each item. It
//   is optional: an unreadable one leaves the item without a price and is counted in a warning.
// - A lot column groups rows into lots (a bin, a pallet, an estate-sale haul): rows with the same lot name
//   and purchase date become one lot. Its cost is read three ways, and each lot says which in a note:
//   1. The cost column is named "lot cost": that is the lot's total, written on one row or repeated on
//      each; values that differ skip the lot. Every item shares it.
//   2. Some rows have no cost: the costs given add up to the lot's total (a haul's receipt written on
//      its first row), and every item shares it.
//   3. Every row has a cost: each item keeps its own, and the lot's total is their sum.
//   Shared costs are split by expected price when every item has one, otherwise evenly (lots.ts).
//   Rows of the same lot name on another day within three days, same year, with no cost of their own join
//   the one day that has a cost (a weekend haul; joinCostlessDays below); same-named days that each have a
//   cost stay separate purchases, with a warning when their shared totals match (repeatedLotCosts).
// - A receipt column ("receipt", "receipt file", "receipt photo") names the receipt's file on each row
//   (2026-11-29, sourcing-row-receipt). The page uploads the files the seller picks with the sheet and
//   keeps each on the purchase that names it (receiptPlan below): a lot's rows put theirs on the lot,
//   a row outside a lot on its first item. Only a value ending in a receipt's extension is a file name;
//   a link, a "yes" or a receipt number is left alone and counted in a warning.
import {
  MAX_RECEIPTS_PER_PURCHASE,
  receiptBaseName,
  receiptExtension,
  receiptKey,
} from "@shared/receipts";

import { allocateLotCost, type LotSplit } from "../books/lots";
import {
  type ColumnSpec,
  ImportFormatError,
  normHeader,
  parseDate,
  parseMoney,
  readTable,
} from "./parse";

export const MAX_SHEET_ITEMS = 5000;
const MAX_ROW_QUANTITY = 500;

export interface SheetItem {
  line: number;
  title: string;
  sku: string | null;
  acquiredDate: string;
  costCents: number;
  source: string | null;
  status: "in_stock" | "written_off" | "personal_use";
  disposedDate: string | null;
  /** What the seller expects it to sell for, from an expected price column. */
  estimatedValueCents: number | null;
  /** Index into `lots` when the row named a lot. */
  lot: number | null;
  /** False for a lot item whose cost is its share of the lot's total. */
  costIsManual: boolean;
  /** Receipt file names on the item's row (its first item only for a row of several), as written. */
  receipts: string[];
}

export interface SheetLot {
  name: string;
  acquiredDate: string;
  totalCostCents: number;
  splitBy: LotSplit;
  /** The first source named on its rows, used as the lot's vendor. */
  vendor: string | null;
  itemCount: number;
  /** How the lot's cost was read, for the preview. */
  note: string;
  /** Receipt file names on its rows, each once. */
  receipts: string[];
}

export interface SheetParseResult {
  items: SheetItem[];
  lots: SheetLot[];
  rowCount: number;
  skipped: { line: number; reason: string }[];
  warnings: string[];
  /** The header text matched for each field, so the page can show what was read. */
  matched: Record<string, string>;
}

type Field =
  | "title"
  | "sku"
  | "quantity"
  | "unitCost"
  | "totalCost"
  | "bought"
  | "status"
  | "removed"
  | "sold"
  | "source"
  | "expected"
  | "lot"
  | "receipt";

const SPEC: ColumnSpec<Field> = {
  bought: {
    required: true,
    names: [
      "date bought",
      "purchase date",
      "date purchased",
      "purchased",
      "bought",
      "buy date",
      "date acquired",
      "acquired",
      "acquired date",
      "sourced",
      "sourced date",
      "date sourced",
      "sourcing date",
    ],
  },
  title: {
    names: [
      "item",
      "item name",
      "item title",
      "title",
      "name",
      "description",
      "product",
      "product name",
      "listing title",
    ],
  },
  sku: {
    names: ["sku", "custom label", "item sku", "seller sku", "inventory id", "item code", "code"],
  },
  quantity: {
    names: ["quantity", "qty", "units", "count", "quantity bought", "qty bought"],
  },
  unitCost: {
    names: [
      "unit cost",
      "cost each",
      "cost per item",
      "cost per unit",
      "cost",
      "price paid",
      "purchase price",
      "paid",
      "cost basis",
      "cogs",
      "buy price",
      "bought for",
    ],
  },
  totalCost: {
    names: ["total cost", "total paid", "lot cost", "extended cost", "line total"],
  },
  status: { names: ["status", "disposition"] },
  // What the seller expects to sell it for. "Price" alone and "sale price" are left out: in sellers'
  // sheets they are as often what it did sell for.
  expected: {
    names: [
      "expected price",
      "expected sale price",
      "expected selling price",
      "expected value",
      "list price",
      "listing price",
      "listed price",
      "listed at",
      "asking price",
      "target price",
      "estimated value",
      "est value",
      "estimated price",
      "est price",
      "resale value",
      "resale price",
    ],
  },
  lot: { names: ["lot", "lot name", "lot #", "lot number", "lot id", "lot no"] },
  receipt: {
    names: [
      "receipt",
      "receipts",
      "receipt file",
      "receipt files",
      "receipt file name",
      "receipt filename",
      "receipt photo",
      "receipt image",
      "receipt scan",
      "receipt pdf",
      "photo of receipt",
    ],
  },
  removed: {
    names: [
      "date removed",
      "removed date",
      "removed",
      "date disposed",
      "disposed date",
      "disposed",
    ],
  },
  sold: { names: ["date sold", "sold date", "sold on", "sale date"] },
  // Where it was bought. "Location" is left out: in sellers' sheets it is usually the storage bin.
  source: {
    names: [
      "source",
      "sourced from",
      "sourced at",
      "sourcing location",
      "where bought",
      "where purchased",
      "where sourced",
      "bought from",
      "bought at",
      "purchased from",
      "purchased at",
      "store",
      "vendor",
      "supplier",
    ],
  },
};

const PERSONAL = /^(personal|kept|keep|withdrawn)/i;
const WRITTEN_OFF =
  /^(donat|lost|stolen|damaged|trash|discard|written off|write-off|write off|destroyed|scrapped)/i;
const SOLD = /^sold/i;

const usdText = (cents: number) =>
  `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * The receipt file names in one cell: separated by ";", "|" or a line break, or by commas when every
 * part is a file name. A value that is not a file name (a link, "yes", a receipt number) gives none and
 * says why, for the warning.
 */
export function readReceiptCell(raw: string): { names: string[]; link: boolean; other: boolean } {
  const value = raw.trim();
  if (!value) return { names: [], link: false, other: false };
  if (/^https?:\/\//i.test(value)) return { names: [], link: true, other: false };
  let parts = value.split(/[;|\n]/).map((p) => p.trim());
  if (parts.length === 1) {
    const commas = value.split(",").map((p) => p.trim());
    if (commas.length > 1 && commas.every((p) => receiptExtension(p))) parts = commas;
  }
  const seen = new Set<string>();
  const names: string[] = [];
  let other = false;
  for (const p of parts) {
    if (!p) continue;
    const base = receiptBaseName(p).slice(0, 200);
    if (!base || !receiptExtension(base) || /^https?:/i.test(p)) {
      other = true;
      continue;
    }
    const k = base.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    names.push(base);
  }
  return { names, link: false, other: other && names.length === 0 };
}

/** Splits a row total over `n` items: equal shares, leftover cents to the first items. */
export function splitCents(totalCents: number, n: number): number[] {
  const base = Math.floor(totalCents / n);
  const extra = totalCents - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < extra ? 1 : 0));
}

export function parseInventorySheet(text: string): SheetParseResult {
  const table = readTable(text, SPEC, "sourcing sheet");
  const m = table.matched;
  const missing: { field: string; expectedOneOf: readonly string[] }[] = [];
  if (m.title === undefined && m.sku === undefined)
    missing.push({
      field: "title or sku",
      expectedOneOf: [...SPEC.title.names, ...SPEC.sku.names],
    });
  if (m.unitCost === undefined && m.totalCost === undefined)
    missing.push({
      field: "cost",
      expectedOneOf: [...SPEC.unitCost.names, ...SPEC.totalCost.names],
    });
  if (missing.length)
    throw new ImportFormatError(
      "This doesn't look like a sourcing sheet: missing required columns.",
      missing,
    );

  const items: SheetItem[] = [];
  const skipped: SheetParseResult["skipped"] = [];
  const warnings: string[] = [];
  let soldStatusRows = 0;
  let badExpected = 0;
  let receiptLinks = 0;
  let receiptOther = 0;
  let truncated = false;
  const groups = new Map<
    string,
    {
      name: string;
      acquiredDate: string;
      /** Other purchase dates whose costless rows joined this lot (joinCostlessDays). */
      joined: string[];
      rows: {
        line: number;
        items: SheetItem[];
        rowCostCents: number | null;
        /** From the row-total column alone (the "lot cost" reading). */
        rowTotalCents: number | null;
        source: string | null;
        receipts: string[];
      }[];
    }
  >();

  for (const row of table.rows) {
    const skip = (reason: string) => skipped.push({ line: row.line, reason });
    const title = (row.get("title") ?? "").slice(0, 300);
    const sku = (row.get("sku") ?? "").slice(0, 100) || null;
    const source = (row.get("source") ?? "").trim().slice(0, 200) || null;
    if (!title && !sku) {
      skip("No item name or SKU.");
      continue;
    }
    const acquiredDate = parseDate(row.get("bought"));
    if (!acquiredDate) {
      skip(`Purchase date not readable: ${JSON.stringify(row.get("bought") ?? "")}.`);
      continue;
    }

    let quantity = 1;
    const rawQty = row.get("quantity");
    if (rawQty) {
      const q = Number(rawQty.replace(/,/g, ""));
      if (!Number.isInteger(q) || q < 1) {
        skip(`Quantity must be a whole number of 1 or more: ${JSON.stringify(rawQty)}.`);
        continue;
      }
      if (q > MAX_ROW_QUANTITY) {
        skip(`Quantity ${q} is more than ${MAX_ROW_QUANTITY} on one row; add it as a lot instead.`);
        continue;
      }
      quantity = q;
    }

    const lotName = (row.get("lot") ?? "").trim().slice(0, 200);
    // null: no cost on the row, which only a lot row may leave out.
    let costs: number[] | null;
    let rowCostCents: number | null = null;
    let rowTotalCents: number | null = null;
    try {
      const unit = parseMoney(row.get("unitCost"));
      const total = parseMoney(row.get("totalCost"));
      if (total != null) {
        if (total < 0) throw new Error("negative");
        costs = splitCents(total, quantity);
        rowCostCents = total;
        rowTotalCents = total;
      } else if (unit != null) {
        if (unit < 0) throw new Error("negative");
        costs = Array.from({ length: quantity }, () => unit);
        rowCostCents = unit * quantity;
      } else if (lotName) {
        costs = null;
      } else {
        skip("No cost on this row.");
        continue;
      }
    } catch {
      skip(
        `Cost not readable: ${JSON.stringify(row.get("totalCost") || row.get("unitCost") || "")}.`,
      );
      continue;
    }

    let status: SheetItem["status"] = "in_stock";
    let disposedDate: string | null = null;
    const rawStatus = (row.get("status") ?? "").trim();
    if (PERSONAL.test(rawStatus) || WRITTEN_OFF.test(rawStatus)) {
      disposedDate = parseDate(row.get("removed"));
      if (!disposedDate) {
        skip(
          `Status "${rawStatus}" needs the date it left inventory (a "date removed" column), so the right year's Schedule C counts it.`,
        );
        continue;
      }
      status = PERSONAL.test(rawStatus) ? "personal_use" : "written_off";
    } else if (SOLD.test(rawStatus)) {
      soldStatusRows++;
    }

    let estimatedValueCents: number | null = null;
    const rawExpected = (row.get("expected") ?? "").trim();
    if (rawExpected) {
      try {
        const v = parseMoney(rawExpected);
        if (v != null && v > 0) estimatedValueCents = v;
        else if (v == null || v < 0) badExpected++;
      } catch {
        badExpected++;
      }
    }

    if (items.length + quantity > MAX_SHEET_ITEMS) {
      truncated = true;
      skip(`More than ${MAX_SHEET_ITEMS} items in one file; split the sheet.`);
      continue;
    }
    const cell = readReceiptCell(row.get("receipt") ?? "");
    if (cell.link) receiptLinks++;
    else if (cell.other) receiptOther++;
    const made: SheetItem[] = [];
    for (let k = 0; k < quantity; k++) {
      made.push({
        line: row.line,
        title: title || (sku as string),
        sku,
        acquiredDate,
        costCents: costs?.[k] ?? 0,
        source,
        status,
        disposedDate,
        estimatedValueCents,
        lot: null,
        costIsManual: true,
        // One receipt covers the whole row, so it is kept once, on the row's first item.
        receipts: k === 0 && !lotName ? cell.names : [],
      });
    }
    if (lotName) {
      const key = JSON.stringify([lotName.toLowerCase().replace(/\s+/g, " "), acquiredDate]);
      let g = groups.get(key);
      if (!g) {
        g = { name: lotName, acquiredDate, joined: [], rows: [] };
        groups.set(key, g);
      }
      g.rows.push({
        line: row.line,
        items: made,
        rowCostCents,
        rowTotalCents,
        source,
        receipts: cell.names,
      });
    } else items.push(...made);
  }

  const ambiguous = joinCostlessDays(groups);
  const lots: SheetLot[] = [];
  /** Lots whose items share one total (not "every row has its own cost"), for repeatedLotCosts. */
  const sharedLots: SheetLot[] = [];
  const byLotCost = m.totalCost !== undefined && normHeader(m.totalCost) === "lotcost";
  for (const g of groups.values()) {
    const groupItems = g.rows.flatMap((r) => r.items);
    const lotCosts = byLotCost ? g.rows.filter((r) => r.rowTotalCents != null) : [];
    const costed = g.rows.filter((r) => r.rowCostCents != null);
    const label = `Lot "${g.name}" (${g.acquiredDate})`;
    const skipGroup = (reason: string) => {
      for (const r of g.rows) skipped.push({ line: r.line, reason });
    };
    if (costed.length === 0) {
      const near = ambiguous.get(g);
      skipGroup(
        near
          ? `${label} has no cost on any of its rows, and lots of the same name bought on ${near.join(" and ")} could both be the purchase it belongs to; give its rows the date of the one that paid for it.`
          : `${label} has no cost on any of its rows.`,
      );
      continue;
    }
    let total: number;
    let shared: boolean;
    let note: string;
    if (lotCosts.length > 0) {
      const values = new Set(lotCosts.map((r) => r.rowTotalCents as number));
      if (values.size > 1) {
        skipGroup(
          `${label}: its rows give different lot costs (${[...values].map(usdText).join(", ")}); write the lot's total once, or the same on each row.`,
        );
        continue;
      }
      total = lotCosts[0]?.rowTotalCents ?? 0;
      shared = true;
      note = `the "${m.totalCost}" column, ${usdText(total)}, shared by its items`;
    } else if (costed.length < g.rows.length) {
      total = costed.reduce((s, r) => s + (r.rowCostCents ?? 0), 0);
      shared = true;
      note =
        costed.length === 1
          ? `${usdText(total)} from line ${costed[0]?.line}, shared by its items`
          : `the ${costed.length} costs on its rows added up to ${usdText(total)} and shared by its items (${g.rows.length - costed.length} rows had none)`;
    } else {
      total = costed.reduce((s, r) => s + (r.rowCostCents ?? 0), 0);
      shared = false;
      note = `every row has its own cost; the lot's total is their sum, ${usdText(total)}`;
    }
    const index = lots.length;
    let splitBy: LotSplit = "even";
    if (shared) {
      const priced = groupItems.filter((i) => i.estimatedValueCents != null).length;
      splitBy = priced === groupItems.length ? "value" : "even";
      const alloc = allocateLotCost(
        total,
        groupItems.map((i, k) => ({
          id: String(k),
          manualCostCents: null,
          estimatedValueCents: i.estimatedValueCents,
        })),
        splitBy,
      );
      groupItems.forEach((i, k) => {
        i.costCents = alloc.costs.get(String(k)) ?? 0;
        i.costIsManual = false;
      });
      note +=
        splitBy === "value"
          ? " by expected price"
          : priced > 0
            ? ` evenly (${groupItems.length - priced} of ${groupItems.length} items have no expected price)`
            : " evenly";
    }
    for (const i of groupItems) {
      i.lot = index;
      items.push(i);
    }
    const lotReceipts: string[] = [];
    const seenReceipts = new Set<string>();
    for (const r of g.rows)
      for (const n of r.receipts)
        if (!seenReceipts.has(receiptKey(n))) {
          seenReceipts.add(receiptKey(n));
          lotReceipts.push(n);
        }
    if (lotReceipts.length > MAX_RECEIPTS_PER_PURCHASE)
      warnings.push(
        `${label} names ${lotReceipts.length} receipt files; a lot keeps up to ${MAX_RECEIPTS_PER_PURCHASE}, so only the first ${MAX_RECEIPTS_PER_PURCHASE} are attached.`,
      );
    if (g.joined.length > 0)
      note += `; its rows dated ${g.joined.join(", ")} had no cost of their own and are read as part of the same purchase (within ${JOIN_DAYS} days, same year)`;
    const lot: SheetLot = {
      name: g.name,
      acquiredDate: g.acquiredDate,
      totalCostCents: total,
      splitBy,
      vendor: g.rows.find((r) => r.source)?.source ?? null,
      itemCount: groupItems.length,
      note: `${label}: ${note}.`,
      receipts: lotReceipts.slice(0, MAX_RECEIPTS_PER_PURCHASE),
    };
    lots.push(lot);
    if (shared) sharedLots.push(lot);
  }

  for (const w of repeatedLotCosts(sharedLots)) warnings.push(w);
  if (m.sold !== undefined || soldStatusRows > 0)
    warnings.push(
      'Sold dates and "sold" statuses in the sheet are not used. Import your marketplace reports: their orders link to these items by SKU and mark them sold on the sale date.',
    );
  if (m.sku === undefined)
    warnings.push(
      "The sheet has no SKU column, so imported sales cannot link to these items automatically; link them on the Sales page.",
    );
  if (truncated) warnings.push(`Only the first ${MAX_SHEET_ITEMS} items were read.`);
  if (badExpected > 0)
    warnings.push(
      `${badExpected === 1 ? "1 row's" : `${badExpected} rows'`} expected price could not be read, so ${
        badExpected === 1 ? "it was" : "they were"
      } left without one.`,
    );

  if (receiptLinks > 0)
    warnings.push(
      `${receiptLinks === 1 ? "1 row's receipt is a link" : `${receiptLinks} rows' receipts are links`}, which are not fetched: download the files and choose them with the sheet.`,
    );
  if (receiptOther > 0)
    warnings.push(
      `${receiptOther === 1 ? "1 row's" : `${receiptOther} rows'`} receipt column has no file name ending in .pdf, .jpg, .jpeg, .png, .webp, .heic or .heif, so nothing is attached from ${receiptOther === 1 ? "it" : "them"}.`,
    );

  const matched: Record<string, string> = {};
  for (const [k, v] of Object.entries(m)) if (v !== undefined) matched[k] = v;
  skipped.sort((a, b) => a.line - b.line);
  return { items, lots, rowCount: table.rows.length, skipped, warnings, matched };
}

// A haul bought over several days (an estate sale's Friday and Saturday) is often written with the lot's
// cost on the first day's rows only (2026-12-01, sourcing-sheet-lots-part-2). Grouped by name and date,
// the later day's rows have no cost and would be skipped. So a same-named group with no cost on any row
// joins the one same-named group that has a cost, bought within JOIN_DAYS days in the same calendar year
// (a lot never spans two Schedule Cs). The lot takes the earliest date; each item keeps its own.
// Only rows that would otherwise be skipped move: two same-named groups that each carry a cost stay two
// purchases (two $20 Goodwill bins on Monday and Tuesday are two lots), since a cost is never guessed.
// A costless group with two candidates is left to be skipped, and the reason names both dates.
export const JOIN_DAYS = 3;

type Group = {
  name: string;
  acquiredDate: string;
  joined: string[];
  rows: { rowCostCents: number | null }[];
};

const dayNumber = (iso: string) =>
  Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000;

function joinCostlessDays<G extends Group>(groups: Map<string, G>): Map<G, string[]> {
  const byName = new Map<string, G[]>();
  for (const g of groups.values()) {
    const k = g.name.toLowerCase().replace(/\s+/g, " ");
    const list = byName.get(k) ?? [];
    list.push(g);
    byName.set(k, list);
  }
  const ambiguous = new Map<G, string[]>();
  for (const list of byName.values()) {
    if (list.length < 2) continue;
    const hasCost = (g: G) => g.rows.some((r) => r.rowCostCents != null);
    const costed = list.filter(hasCost);
    for (const g of list) {
      if (hasCost(g)) continue;
      const near = costed.filter(
        (c) =>
          c.acquiredDate.slice(0, 4) === g.acquiredDate.slice(0, 4) &&
          Math.abs(dayNumber(c.acquiredDate) - dayNumber(g.acquiredDate)) <= JOIN_DAYS,
      );
      if (near.length > 1) {
        ambiguous.set(
          g,
          near.map((c) => c.acquiredDate),
        );
        continue;
      }
      const into = near[0];
      if (!into) continue;
      into.rows.push(...g.rows);
      into.joined.push(g.acquiredDate);
      g.rows = [];
    }
  }
  for (const [key, g] of groups) {
    if (g.rows.length === 0) {
      groups.delete(key);
      continue;
    }
    if (g.joined.length === 0) continue;
    // The lot is dated the first day of the haul; the joined dates are listed in order.
    const dates = [g.acquiredDate, ...g.joined].sort();
    g.acquiredDate = dates[0] as string;
    g.joined = dates.slice(1);
  }
  return ambiguous;
}

// Two same-named lots a few days apart with the same total, each from shared costs, look like one haul whose
// cost was written on each day's rows: imported as two, the cost is counted twice. Not guessed either way;
// the seller is told.
function repeatedLotCosts(shared: SheetLot[]): string[] {
  const out: string[] = [];
  for (let a = 0; a < shared.length; a++)
    for (let b = a + 1; b < shared.length; b++) {
      const x = shared[a] as SheetLot;
      const y = shared[b] as SheetLot;
      if (
        x.name.toLowerCase().replace(/\s+/g, " ") === y.name.toLowerCase().replace(/\s+/g, " ") &&
        x.totalCostCents === y.totalCostCents &&
        x.acquiredDate.slice(0, 4) === y.acquiredDate.slice(0, 4) &&
        Math.abs(dayNumber(x.acquiredDate) - dayNumber(y.acquiredDate)) <= JOIN_DAYS
      ) {
        const [first, second] = x.acquiredDate <= y.acquiredDate ? [x, y] : [y, x];
        out.push(
          `Lots "${first.name}" (${first.acquiredDate}) and "${second.name}" (${second.acquiredDate}) both cost ${usdText(x.totalCostCents)}. If they are one purchase with its cost written on each day's rows, it is counted twice: write the cost on one day's rows only, or give them one date.`,
        );
      }
    }
  return out;
}
