// The "Add a lot" form's item lines: one item per line, typed as "title | SKU | cost | expected price"
// or pasted straight from a spreadsheet (cells separated by tabs). A first line naming the columns
// ("Item", "Title", "Name") is a copied header and is left out. Blank lines are ignored.

export interface LotLine {
  title: string;
  sku: string | null;
  costCents: number | null;
  estimatedValueCents: number | null;
}

const HEADER = /^(item|items|title|item name|item title|name|description|product)$/i;

/**
 * "$1,200.50" -> 120050, "$.99" -> 99, "5." -> 500; throws naming the line when a cell is not a dollar
 * amount. A cents-only figure with no leading zero is read as the CSV importer reads it (importers/parse.ts).
 */
function cents(cell: string, line: number, what: string): number | null {
  const t = cell.replace(/[$,\s]/g, "");
  if (t === "") return null;
  if (!/^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(t))
    throw new Error(`Line ${line}: "${cell}" is not a ${what}.`);
  return Math.round(Number(t) * 100);
}

export function parseLotLines(text: string): LotLine[] {
  const out: LotLine[] = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((raw, i) => {
    if (!raw.trim()) return;
    const cells = (raw.includes("\t") ? raw.split("\t") : raw.split("|")).map((c) => c.trim());
    const [title = "", sku = "", cost = "", value = ""] = cells;
    if (out.length === 0 && HEADER.test(title)) return;
    if (!title) throw new Error(`Line ${i + 1} has no item title.`);
    out.push({
      title,
      sku: sku || null,
      costCents: cents(cost, i + 1, "cost"),
      estimatedValueCents: cents(value, i + 1, "price") || null,
    });
  });
  return out;
}

/**
 * A lot split by receipt (services/books/lots.ts, "receipt"): the cost column holds each line's price on the
 * receipt, which weights its share of the receipt's total (sales tax and receipt-wide discounts included),
 * not a typed-in cost the item keeps. A line with no price is sent with none, and the lot is split evenly
 * until every item has one.
 */
export function receiptLines(lines: LotLine[]) {
  return lines.map(({ costCents, ...rest }) => ({
    ...rest,
    costCents: null,
    receiptPriceCents: costCents,
  }));
}

/**
 * What a receipt total adds to (positive: sales tax, fees) or takes from (negative: coupons, discounts) the
 * lines' prices, spread over the items by a receipt split. Null when a line has no price.
 */
export function receiptDifference(totalCents: number, lines: LotLine[]): number | null {
  if (lines.length === 0 || lines.some((l) => l.costCents == null)) return null;
  return totalCents - lines.reduce((s, l) => s + (l.costCents ?? 0), 0);
}
