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
        g = { name: lotName, acquiredDate, rows: [] };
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

  const lots: SheetLot[] = [];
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
      skipGroup(`${label} has no cost on any of its rows.`);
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
    lots.push({
      name: g.name,
      acquiredDate: g.acquiredDate,
      totalCostCents: total,
      splitBy,
      vendor: g.rows.find((r) => r.source)?.source ?? null,
      itemCount: groupItems.length,
      note: `${label}: ${note}.`,
      receipts: lotReceipts.slice(0, MAX_RECEIPTS_PER_PURCHASE),
    });
  }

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
