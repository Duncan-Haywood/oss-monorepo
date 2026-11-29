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

/** "$1,200.50" -> 120050; throws naming the line when a cell is not a dollar amount. */
function cents(cell: string, line: number, what: string): number | null {
  const t = cell.replace(/[$,\s]/g, "");
  if (t === "") return null;
  if (!/^\d+(\.\d{1,2})?$/.test(t)) throw new Error(`Line ${line}: "${cell}" is not a ${what}.`);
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
