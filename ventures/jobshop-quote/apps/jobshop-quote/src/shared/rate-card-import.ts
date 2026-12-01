// Rate-card import: the shop's own price list (a CSV, a tab-separated paste from Excel or Google
// Sheets, or an .xlsx read in the browser by ./sheet) into machines, materials or finishing rows.
//
// Two pure steps, the same code in the browser (preview) and the Worker (final check):
// 1. readRateSheet(kind, grid): find the header row, map columns by their names, read each cell.
//    Only columns the sheet has become values; a blank cell sets nothing.
// 2. planRateImport(kind, rows, existing): match each row to an existing rate by name (case and
//    spacing ignored), merge, and validate the merged row with the same schema the editor uses.
//
// No price is ever guessed (docs/ARCHITECTURE.md, "No invented prices"): a cell that is not a clear
// amount, a percentage written as a bare fraction, a unit the card does not use ($/kg, g/cm³) or a
// column whose meaning is ambiguous ("Price" on a material) is an error or an ignored column, named
// with its row and column. Unit conversions are only the exact ones (hours to minutes, weeks to days).
import type { z } from "zod";
import {
  type FinishingOpDto,
  finishingOpInputSchema,
  MAX_RATE_IMPORT_ROWS,
  type MachineDto,
  type MaterialDto,
  machineInputSchema,
  materialInputSchema,
} from "./api";
import {
  headerCurrencyMark,
  markFits,
  otherCurrencyMessage,
  shopCurrency,
  splitCurrencyMark,
} from "./currency";
import { MACHINE_KINDS, type MachineKind, type MaterialPricing } from "./enums";

export type RateImportKind = "machines" | "materials" | "finishing-ops";
export type Grid = string[][];

export interface MachineImportValues {
  name: string;
  kind?: MachineKind;
  hourlyRateCents?: number;
  setupRateCents?: number | null;
  defaultSetupMinutes?: number;
  removalRateIn3PerMin?: number | null;
  cutSpeedInPerMin?: number | null;
  pierceSeconds?: number | null;
  secondsPerBend?: number | null;
  secondsPerHole?: number | null;
  drillFeedInPerMin?: number | null;
  secondsPerTappedHole?: number | null;
  peckDepthDiameters?: number | null;
  secondsPerPeck?: number | null;
  active?: boolean;
}
export interface MaterialImportValues {
  name: string;
  pricingBasis?: MaterialPricing;
  pricePerLbCents?: number | null;
  densityLbPerIn3?: number | null;
  sheetThicknessIn?: number | null;
  sheetWidthIn?: number | null;
  sheetLengthIn?: number | null;
  nestGapIn?: number | null;
  stockPriceCents?: number | null;
  stockDescription?: string | null;
  pricePerFootCents?: number | null;
  pricePerCwtCents?: number | null;
  pricePerMetreCents?: number | null;
  cutAllowanceIn?: number | null;
  barLengthIn?: number | null;
  barRemnantIn?: number | null;
  scrapBps?: number;
  minChargeCents?: number;
  active?: boolean;
}
export interface FinishingImportValues {
  name: string;
  perPartCents?: number;
  lotChargeCents?: number;
  outsideService?: boolean;
  /** The outside service's vendor and the customer's approval code for it (AS9102 Form 2). */
  vendor?: string;
  supplierCode?: string;
  leadDays?: number | null;
  active?: boolean;
}
export type ImportValues = MachineImportValues | MaterialImportValues | FinishingImportValues;

export interface ImportRow<V = ImportValues> {
  /** Spreadsheet row number (1 = the first line of the file). */
  row: number;
  values: V;
  warnings: string[];
}
export interface RowProblem {
  row: number;
  message: string;
}
export interface RateSheet<V = ImportValues> {
  kind: RateImportKind;
  /** Row number of the header line, or null when none was found. */
  headerRow: number | null;
  /** Columns used: the sheet's header text and what it was read as. */
  columns: { header: string; field: string; label: string }[];
  /** Columns left out, with why. */
  ignored: { header: string; reason: string }[];
  rows: ImportRow<V>[];
  errors: RowProblem[];
  skipped: RowProblem[];
  /** A problem with the whole sheet (no header, no name column, too many rows). */
  fatal: string | null;
}

// ---------------------------------------------------------------------------------------------
// Columns

type Reader =
  | "text"
  | "money"
  | "percent"
  | "real"
  | "minutes"
  | "minutesFromHours"
  | "days"
  | "daysFromWeeks"
  | "kind"
  | "basis"
  | "bool"
  | "boolInverted"
  | "vendor";
interface Column {
  field: string;
  label: string;
  read: Reader;
}
interface Rule {
  test: (h: string) => boolean;
  col: Column | { refuse: string };
}

const has = (h: string, ...words: string[]) => words.some((w) => h.includes(w));
const rx = (h: string, re: RegExp) => re.test(h);

/**
 * Lower case, "per" for "/", spaces around symbols collapsed: "Rate ($/HR)" -> "rate ($ per hr)".
 * The currency mark a header names ("€", "CA$", "EUR") reads as "$", so a rule that knows a money
 * column by its "$" knows it in any currency; mapHeader checks the currency itself.
 */
export function normHeader(s: string): string {
  const mark = headerCurrencyMark(s);
  let t = s;
  if (mark) {
    const at = t.toLowerCase().indexOf(mark.mark.toLowerCase());
    if (at >= 0) t = `${t.slice(0, at)}$${t.slice(at + mark.mark.length)}`;
  }
  return t
    .replace(/³/g, "3")
    .toLowerCase()
    .replace(/\s*\/\s*/g, " per ")
    .replace(/[_\s]+/g, " ")
    .trim();
}

const MACHINE_RULES: Rule[] = [
  {
    test: (h) => has(h, "setup") && rx(h, /\$|rate|cost|price|per h|per hour/),
    col: { field: "setupRateCents", label: "Setup rate ($/hr)", read: "money" },
  },
  {
    test: (h) => has(h, "setup") && rx(h, /\bmin/),
    col: { field: "defaultSetupMinutes", label: "Setup minutes", read: "minutes" },
  },
  {
    test: (h) => has(h, "setup") && rx(h, /\bh(ou)?rs?\b|\bhours?\b/),
    col: {
      field: "defaultSetupMinutes",
      label: "Setup minutes (from hours)",
      read: "minutesFromHours",
    },
  },
  {
    test: (h) => has(h, "setup"),
    col: { refuse: 'say whether it is a rate ($/hr) or a time ("setup minutes", "setup hours")' },
  },
  {
    test: (h) => rx(h, /removal|\bmrr\b|cubic|in3|in\^3/),
    col: { field: "removalRateIn3PerMin", label: "Removal rate (in³/min)", read: "real" },
  },
  // Peck columns come before the hole, feed and rate rules: "Peck time per hole (s)" is a peck time.
  {
    test: (h) => has(h, "peck") && rx(h, /\bmin|\bh(ou)?rs?\b/),
    col: { refuse: "give the peck time in seconds" },
  },
  {
    test: (h) => has(h, "peck") && rx(h, /\bs\b|\bsec|time/),
    col: { field: "secondsPerPeck", label: "Seconds per peck", read: "real" },
  },
  {
    test: (h) => has(h, "peck") && rx(h, /\bx ?d\b|×d|\bd\b|diam/),
    col: { field: "peckDepthDiameters", label: "Peck depth (×D)", read: "real" },
  },
  {
    test: (h) => has(h, "peck"),
    col: {
      refuse:
        'give the peck depth in drill diameters ("Peck depth (xD)") and the time in seconds ("Seconds per peck")',
    },
  },
  {
    test: (h) => has(h, "drill") && rx(h, /feed|penetration|\bipm\b|in per min|inch(es)? per min/),
    col: { field: "drillFeedInPerMin", label: "Drill feed (in/min)", read: "real" },
  },
  {
    test: (h) =>
      (has(h, "pierce", "bend") || rx(h, /\bholes?\b|\btap(s|ped|ping)?\b/)) &&
      rx(h, /\bmin|\bh(ou)?rs?\b/),
    col: { refuse: "give pierce, bend, hole and tapping times in seconds" },
  },
  {
    test: (h) => rx(h, /\btap(s|ped|ping)?\b/),
    col: { field: "secondsPerTappedHole", label: "Seconds per tapped hole", read: "real" },
  },
  {
    test: (h) => has(h, "pierce"),
    col: { field: "pierceSeconds", label: "Pierce time (s)", read: "real" },
  },
  {
    test: (h) => has(h, "bend"),
    col: { field: "secondsPerBend", label: "Seconds per bend", read: "real" },
  },
  {
    test: (h) => rx(h, /\bholes?\b/),
    col: { field: "secondsPerHole", label: "Seconds per hole", read: "real" },
  },
  {
    test: (h) => rx(h, /cut(ting)? speed|feed ?rate|\bipm\b|in per min|inch(es)? per min/),
    col: { field: "cutSpeedInPerMin", label: "Cut speed (in/min)", read: "real" },
  },
  {
    test: (h) =>
      rx(h, /\brate\b|per h(ou)?r\b|per hour|hourly|\$ per|burden|shop rate|labor|labour/),
    col: { field: "hourlyRateCents", label: "Hourly rate", read: "money" },
  },
  {
    test: (h) => rx(h, /^(type|kind|category|process|machine type|machine kind|equipment type)$/),
    col: { field: "kind", label: "Kind", read: "kind" },
  },
  {
    test: (h) => rx(h, /^(active|in use|status|retired)$/),
    col: { field: "active", label: "Active", read: "bool" },
  },
  {
    test: (h) =>
      rx(
        h,
        /^(machine|machine name|name|equipment|work ?cent(er|re)|resource|description|machine description|asset)$/,
      ),
    col: { field: "name", label: "Name", read: "text" },
  },
];

/** A sheet-size or nest-gap header (the unit check reads it before the fields do). */
const NEST_GAP_HEADER = /\bnest(ing)? (gap|spacing)\b|\bpart (gap|spacing)\b|^(gap|spacing)\b/;
/** Per-foot stock (bar, tube, extrusion): the supplier's price-list columns. */
const PER_FOOT_HEADER = /per (lineal |linear )?(ft|foot|feet)\b|\bper lf\b|\b(ft|foot) price\b/;
const CUT_ALLOWANCE_HEADER =
  /\b(cut|kerf|cutoff|cut off|saw) allowance\b|^kerf( \(?(in|inch|inches)\)?)?$/;
const BAR_LENGTH_HEADER = /\b(bar|stick|stock|random|mill) length\b|\bbar len\b/;
const REMNANT_HEADER = /\bremnant\b|\bbar end\b|\bend (drop|cut)\b|\bbar drop\b|\bchuck drop\b/;
const SHEET_SIZE_HEADER = new RegExp(
  `\\bsheet (width|length|w|l)\\b|^(width|length)\\b|${NEST_GAP_HEADER.source}`,
);

const MATERIAL_RULES: Rule[] = [
  {
    test: (h) => rx(h, /per (kg|kilo)|\$ ?per ?kg/),
    col: {
      refuse: "the rate card prices material per lb; convert the column (price per kg ÷ 2.20462)",
    },
  },
  {
    // Kept exactly as the supplier quotes it: $412.50/cwt is $4.125/lb, which whole cents cannot hold.
    test: (h) => rx(h, /\bcwt\b|hundredweight|per 100 ?(lb|lbs|pounds?)\b/),
    col: { field: "pricePerCwtCents", label: "Price per cwt", read: "money" },
  },
  {
    test: (h) => rx(h, /per (m|metre|meter|lm)\b|per (lineal|linear) (metre|meter)\b/),
    col: { field: "pricePerMetreCents", label: "Price per metre", read: "money" },
  },
  {
    test: (h) => rx(h, PER_FOOT_HEADER),
    col: { field: "pricePerFootCents", label: "Price per ft", read: "money" },
  },
  {
    test: (h) =>
      (rx(h, CUT_ALLOWANCE_HEADER) || rx(h, BAR_LENGTH_HEADER) || rx(h, REMNANT_HEADER)) &&
      rx(h, /\b(mm|millimet(er|re)s?|cm|ft|feet|foot|m)\b|'/),
    col: {
      refuse:
        "cut allowance, bar length and remnant on the card are in inches; convert the column (mm ÷ 25.4, feet × 12)",
    },
  },
  {
    test: (h) => rx(h, CUT_ALLOWANCE_HEADER),
    col: { field: "cutAllowanceIn", label: "Cut allowance (in)", read: "real" },
  },
  {
    test: (h) => rx(h, BAR_LENGTH_HEADER),
    col: { field: "barLengthIn", label: "Bar length (in)", read: "real" },
  },
  {
    test: (h) => rx(h, REMNANT_HEADER),
    col: { field: "barRemnantIn", label: "Bar remnant (in)", read: "real" },
  },
  {
    test: (h) => rx(h, /g per cm|g per cc|kg per m|g per ml/),
    col: { refuse: "density on the card is lb/in³; convert the column (g/cm³ × 0.036127)" },
  },
  {
    test: (h) => rx(h, /thick|gauge|\bga\b/) && rx(h, /\b(mm|millimet(er|re)s?)\b|gauge|\bga\b/),
    col: {
      refuse:
        "sheet thickness on the card is in inches; convert the column (mm ÷ 25.4, or the gauge's inches from your supplier's chart)",
    },
  },
  {
    test: (h) => rx(h, /thick/),
    col: { field: "sheetThicknessIn", label: "Sheet thickness (in)", read: "real" },
  },
  {
    test: (h) =>
      rx(h, SHEET_SIZE_HEADER) && rx(h, /\b(mm|millimet(er|re)s?|cm|ft|feet|foot|m)\b|'/),
    col: {
      refuse:
        "sheet size and nest gap on the card are in inches; convert the column (mm ÷ 25.4, feet × 12)",
    },
  },
  {
    test: (h) => rx(h, /\bsheet (width|w)\b|^width\b/),
    col: { field: "sheetWidthIn", label: "Sheet width (in)", read: "real" },
  },
  {
    test: (h) => rx(h, /\bsheet (length|l)\b|^length\b/),
    col: { field: "sheetLengthIn", label: "Sheet length (in)", read: "real" },
  },
  {
    test: (h) => rx(h, NEST_GAP_HEADER),
    col: { field: "nestGapIn", label: "Nest gap (in)", read: "real" },
  },
  {
    test: (h) => rx(h, /density|lb per in/),
    col: { field: "densityLbPerIn3", label: "Density (lb/in³)", read: "real" },
  },
  {
    test: (h) => rx(h, /scrap|waste|\bdrop\b|kerf/),
    col: { field: "scrapBps", label: "Scrap %", read: "percent" },
  },
  {
    test: (h) => rx(h, /\bmin(imum)?\b|\bmin\.? (charge|order)/),
    col: { field: "minChargeCents", label: "Minimum charge", read: "money" },
  },
  {
    test: (h) => rx(h, /per (lb|pound)|\bper lbs?\b|\$ per lb|price lb|cost lb|lb price|\$ ?lb\b/),
    col: { field: "pricePerLbCents", label: "Price per lb", read: "money" },
  },
  {
    test: (h) =>
      rx(
        h,
        /(stock|bar|sheet|plate|piece|tube|length|stick|each|ea)\b.*(price|cost|\$)|(price|cost|\$).*\b(stock|bar|sheet|plate|piece|tube|length|stick|each|ea)\b/,
      ) && !rx(h, /size|desc/),
    col: { field: "stockPriceCents", label: "Stock price (per piece)", read: "money" },
  },
  {
    test: (h) =>
      rx(
        h,
        /^(stock|stock size|stock description|bar size|sheet size|form|shape|size|stock form)$/,
      ),
    col: { field: "stockDescription", label: "Stock description", read: "text" },
  },
  {
    test: (h) => rx(h, /basis|priced by|pricing|sold by|unit$|^uom$|^unit of measure$/),
    col: { field: "pricingBasis", label: "Pricing basis", read: "basis" },
  },
  {
    test: (h) => rx(h, /^(price|cost|\$|amount|rate)$/),
    col: {
      refuse:
        'not clear whether it is per lb, per foot or per stock piece: rename it "Price per lb", "Price per ft" or "Stock price"',
    },
  },
  {
    test: (h) => rx(h, /^(active|in use|status|retired)$/),
    col: { field: "active", label: "Active", read: "bool" },
  },
  {
    test: (h) =>
      rx(h, /^(material|material name|name|alloy|grade|description|item|material description)$/),
    col: { field: "name", label: "Name", read: "text" },
  },
];

const FINISHING_RULES: Rule[] = [
  {
    test: (h) => rx(h, /\blead\b|turnaround|\bdays\b|\bweeks?\b/) && rx(h, /\bweeks?\b|\bwks?\b/),
    col: { field: "leadDays", label: "Lead days (from weeks)", read: "daysFromWeeks" },
  },
  {
    test: (h) => rx(h, /\blead\b|turnaround|\bdays\b/),
    col: { field: "leadDays", label: "Lead days", read: "days" },
  },
  {
    test: (h) => rx(h, /in.?house/),
    col: {
      field: "outsideService",
      label: "Outside service (from in-house)",
      read: "boolInverted",
    },
  },
  // The customer's approval code for the vendor (AS9102 Form 2, "Special Process Supplier Code").
  // Before the vendor rules: "Vendor code" and "Supplier approval no." are codes, not names.
  {
    test: (h) => rx(h, /\bcage\b/),
    col: {
      refuse:
        'a CAGE code names the vendor, not the customer\'s approval of it: rename the column "Supplier code" if your customer approves vendors by CAGE code',
    },
  },
  {
    test: (h) =>
      rx(h, /approval|special process|\bspsc\b/) ||
      (rx(h, /vendor|supplier/) && rx(h, /(\b(code|no\.?|number|num|id)|#)$/)),
    col: { field: "supplierCode", label: "Supplier code", read: "text" },
  },
  // "Vendor": usually who does it ("Acme Plating"); a cell that says yes or no is read as the
  // outside-service flag, as this column was before vendors were kept (readRateSheet).
  {
    test: (h) =>
      rx(h, /^(vendor|supplier|processor|plater|finisher|source)s?( name)?\??$/) ||
      rx(h, /\b(vendor|supplier) name\b/),
    col: { field: "vendor", label: "Vendor", read: "vendor" },
  },
  {
    test: (h) => rx(h, /outside|outsourced?|subcontract|sub-contract|external/),
    col: { field: "outsideService", label: "Outside service", read: "bool" },
  },
  {
    test: (h) => rx(h, /\blot\b|batch|per order|per job|\bmin(imum)?\b|setup|per run/),
    col: { field: "lotChargeCents", label: "Lot charge", read: "money" },
  },
  {
    test: (h) =>
      rx(
        h,
        /per (part|piece|pc|unit|ea|each)|\beach\b|\bea\b|unit (price|cost)|piece price|part price/,
      ),
    col: { field: "perPartCents", label: "Per part", read: "money" },
  },
  {
    test: (h) => rx(h, /^(price|cost|\$|amount|rate)$/),
    col: {
      refuse: 'not clear whether it is per part or per lot: rename it "Per part" or "Lot charge"',
    },
  },
  {
    test: (h) => rx(h, /^(active|in use|status|retired)$/),
    col: { field: "active", label: "Active", read: "bool" },
  },
  {
    test: (h) =>
      rx(
        h,
        /^(finish|finishing|finish name|operation|process|name|service|description|treatment|coating)$/,
      ),
    col: { field: "name", label: "Name", read: "text" },
  },
];

const RULES: Record<RateImportKind, Rule[]> = {
  machines: MACHINE_RULES,
  materials: MATERIAL_RULES,
  "finishing-ops": FINISHING_RULES,
};

/** At least one of these must be a column for a header row to count. */
const PRICE_FIELDS: Record<RateImportKind, string[]> = {
  machines: ["hourlyRateCents", "setupRateCents"],
  materials: [
    "pricePerLbCents",
    "stockPriceCents",
    "pricePerFootCents",
    "pricePerCwtCents",
    "pricePerMetreCents",
  ],
  "finishing-ops": ["perPartCents", "lotChargeCents"],
};

/** Example columns for a blank sheet the shop can fill in (the page offers it as a download). */
export const TEMPLATE_HEADERS: Record<RateImportKind, string[]> = {
  machines: [
    "Machine",
    "Kind",
    "Hourly rate",
    "Setup rate",
    "Setup minutes",
    "Removal rate (in3/min)",
    "Cut speed (in/min)",
    "Pierce seconds",
    "Seconds per bend",
    "Seconds per hole",
    "Drill feed (in/min)",
    "Seconds per tapped hole",
    "Peck depth (xD)",
    "Seconds per peck",
  ],
  materials: [
    "Material",
    "Price per lb",
    "Price per cwt",
    "Density (lb/in3)",
    "Sheet thickness (in)",
    "Sheet width (in)",
    "Sheet length (in)",
    "Nest gap (in)",
    "Stock price",
    "Stock description",
    "Price per ft",
    "Price per metre",
    "Cut allowance (in)",
    "Bar length (in)",
    "Bar remnant (in)",
    "Scrap %",
    "Minimum charge",
  ],
  "finishing-ops": [
    "Finish",
    "Per part",
    "Lot charge",
    "Outside service",
    "Vendor",
    "Supplier code",
    "Lead days",
  ],
};

interface Mapped {
  /** column index -> column */
  cols: Map<number, Column>;
  ignored: { header: string; reason: string }[];
  hits: number;
}

function mapHeader(kind: RateImportKind, cells: string[], currency: string | null): Mapped {
  const cols = new Map<number, Column>();
  const ignored: { header: string; reason: string }[] = [];
  const taken = new Set<string>();
  cells.forEach((raw, i) => {
    const header = raw.trim();
    if (!header) return;
    const h = normHeader(header);
    const rule = RULES[kind].find((r) => r.test(h));
    if (!rule) {
      ignored.push({ header, reason: "not a column the rate card has" });
      return;
    }
    if ("refuse" in rule.col) {
      ignored.push({ header, reason: rule.col.refuse });
      return;
    }
    const mark = rule.col.read === "money" ? headerCurrencyMark(header) : null;
    if (mark && !markFits(mark, currency)) {
      ignored.push({ header, reason: `${rule.col.label} ${otherCurrencyMessage(mark, currency)}` });
      return;
    }
    if (taken.has(rule.col.field)) {
      ignored.push({
        header,
        reason: `a second "${rule.col.label}" column; the first one is used`,
      });
      return;
    }
    taken.add(rule.col.field);
    cols.set(i, rule.col);
  });
  const fields = new Set([...cols.values()].map((c) => c.field));
  const priced = PRICE_FIELDS[kind].some((f) => fields.has(f));
  return { cols, ignored, hits: fields.has("name") && priced ? fields.size : 0 };
}

// ---------------------------------------------------------------------------------------------
// Cells

type Read<T> = { ok: true; value: T; warning?: string } | { ok: false; error: string };
const ok = <T>(value: T, warning?: string): Read<T> =>
  warning ? { ok: true, value, warning } : { ok: true, value };
const bad = (error: string): Read<never> => ({ ok: false, error });

/**
 * Trimmed cell text, non-breaking spaces as spaces. A leading apostrophe that exportRateCsv put in
 * front of a cell starting with = + - @ (so a spreadsheet shows it as text, not a formula) is removed.
 */
export const clean = (s: string) =>
  s
    .replace(/\u00a0/g, " ")
    .trim()
    .replace(/^'(?=[=+\-@])/, "");

/**
 * A cell that means "nothing here": empty, or a lone dash. Spreadsheets and the people typing into
 * them write that dash as a hyphen, an en dash, an em dash (Mac and Word autocorrect "--" to it) or
 * a minus sign, so every importer reads them all the same way (red team, 2026-12-01: "—" failed a
 * whole row where "-" was skipped).
 */
export const DASH_CHARS = "\\-\u2010\u2011\u2012\u2013\u2014\u2212";
const LONE_DASH = new RegExp(`^[${DASH_CHARS}]$`);
export const isBlankCell = (s: string) => {
  const t = clean(s);
  return t === "" || LONE_DASH.test(t);
};

/**
 * Excel's Accounting format shows a zero as a currency mark and a dash ("$ -", "- €"), and a sheet
 * saved as CSV keeps that text: read it as 0 in the shop's currency (a mark from another currency
 * falls through to the usual refusal).
 */
const ACCOUNTING_ZERO = new RegExp(
  `^([^\\d.,\\s${DASH_CHARS}][^\\d.,${DASH_CHARS}]{0,3}?)\\s*[${DASH_CHARS}]$|^[${DASH_CHARS}]\\s*([^\\d.,\\s${DASH_CHARS}][^\\d.,${DASH_CHARS}]{0,3})$`,
);
function accountingZero(t: string, currency: string | null): Read<number> | null {
  const m = ACCOUNTING_ZERO.exec(t);
  if (!m) return null;
  const { mark } = m[1] ? splitCurrencyMark(`${m[1].trim()}0`) : splitCurrencyMark(`0${m[2]}`);
  if (!mark || !markFits(mark, currency)) return null;
  return ok(0, `"${t}" read as 0 (a spreadsheet's accounting format shows zero as a dash)`);
}

/** A plain number, commas read by shape: 1,234.50 thousands; 1.234,50 or 29,99 a decimal comma. */
export function readNumber(s: string): number | null {
  let x = clean(s).replace(/\s/g, "");
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(x)) x = x.split(",").join("");
  else if (/^(\d+|\d{1,3}(\.\d{3})+),\d+$/.test(x)) x = x.split(".").join("").replace(",", ".");
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(x)) return null;
  const n = Number(x);
  return Number.isFinite(n) ? n : null;
}

const UNIT_SUFFIX =
  /\s*(\/|per\s+)\s*(hr|hour|h|lb|lbs|pound|part|pc|piece|ea|each|bar|sheet|lot|order|job|run)\.?$/i;

/**
 * An amount in the shop's currency to cents (minor units). "$85", "85.00/hr", "1,250", "USD 12.5",
 * and for a euro shop "€85" or "85,00 €". An amount marked in another currency is refused with
 * both named (nothing converts); a bare "$" fits any dollar or peso shop. Negative, text or #errors
 * refused. `currency` is the shop's ISO code; null is USD.
 */
export function readMoneyCell(s: string, currency: string | null = null): Read<number> {
  const t = clean(s);
  if (/^#/.test(t)) return bad(`shows the spreadsheet error ${t.slice(0, 20)}`);
  const zero = accountingZero(t, currency);
  if (zero) return zero;
  const { mark, rest } = splitCurrencyMark(
    t.replace(UNIT_SUFFIX, "").replace(/\s*\bea(ch)?\.?$/i, ""),
  );
  if (!markFits(mark, currency) && mark)
    return bad(`"${t.slice(0, 30)}" ${otherCurrencyMessage(mark, currency)}`);
  const x = rest;
  if (/^-|^\(.*\)$/.test(x)) return bad("is negative; a rate cannot be below zero");
  const n = readNumber(x);
  if (n === null) return bad(`is not an amount in ${shopCurrency(currency)} ("${t.slice(0, 30)}")`);
  const exact = n * 100;
  const cents = Math.round(exact);
  if (cents > 1_000_000_000) return bad("is too large for a rate");
  // "4,250" is 4250 by shape, but a shop whose currency writes a decimal comma may mean 4.25 (a
  // steel price per kg to three places): keep the reading and say so, never silently 1000x.
  const ambiguous =
    DECIMAL_COMMA_CURRENCIES.has((currency ?? "").toUpperCase()) &&
    /^\d{1,3},\d{3}$/.test(clean(x).replace(/\s/g, ""));
  const notes = [
    ambiguous
      ? `"${t}" read as ${n}; if the comma is a decimal point, write ${x.replace(",", ".")}`
      : "",
    Math.abs(exact - cents) > 1e-6 ? `${t} rounded to the cent` : "",
  ].filter(Boolean);
  return notes.length ? ok(cents, notes.join("; ")) : ok(cents);
}

/** Shop currencies whose home convention writes a decimal comma (EUR mostly; CHF writes a dot). */
const DECIMAL_COMMA_CURRENCIES = new Set(["EUR", "SEK", "NOK", "DKK", "PLN"]);

/** Percent to basis points. "5%" or "5" is five percent; a bare 0.05 is refused (ambiguous). */
export function readPercentCell(s: string): Read<number> {
  const t = clean(s);
  const pct = t.endsWith("%");
  const n = readNumber(pct ? t.slice(0, -1).trim() : t);
  if (n === null) return bad(`is not a percentage ("${t.slice(0, 30)}")`);
  if (!pct && n > 0 && n < 1)
    return bad(`"${t}" could mean ${n}% or ${Math.round(n * 1000) / 10}%: write it with a % sign`);
  const bps = Math.round(n * 100);
  if (bps > 100_000) return bad("is over 1000%");
  return ok(bps);
}

function readReal(s: string): Read<number> {
  const n = readNumber(s);
  return n === null ? bad(`is not a number ("${clean(s).slice(0, 30)}")`) : ok(n);
}

const DURATION_UNIT = /\s*(minutes|mins?|m|hours|hrs?|h|days?|d|weeks?|wks?|w)\.?$/i;
const PER_UNIT: Record<"minutes" | "days", Record<string, number>> = {
  minutes: { m: 1, h: 60 },
  days: { d: 1, w: 7 },
};

/**
 * A whole number of minutes or days. A unit written in the cell ("1.5 hr", "2 weeks") wins over the
 * column's ("Setup hours", "Lead (weeks)"); a unit that does not fit ("3 days" of setup) is refused.
 */
function readInt(s: string, unit: "minutes" | "days", factor = 1, max = 10_000): Read<number> {
  const t0 = clean(s);
  const u = DURATION_UNIT.exec(t0)?.[1]?.toLowerCase();
  if (u) {
    const f = PER_UNIT[unit][u.startsWith("wk") ? "w" : (u[0] ?? "")];
    if (f === undefined) return bad(`"${t0.slice(0, 30)}" is not in ${unit}`);
    factor = f;
  }
  const n = readNumber(u ? t0.replace(DURATION_UNIT, "") : t0);
  if (n === null) return bad(`is not a number of ${unit} ("${t0.slice(0, 30)}")`);
  const exact = n * factor;
  const v = Math.round(exact);
  if (v > max) return bad(`is more than ${max} ${unit}`);
  return Math.abs(v - exact) > 1e-9 ? ok(v, `${clean(s)} rounded to ${v} ${unit}`) : ok(v);
}

const TRUE = /^(y|yes|true|1|x|✓|✔|active|on|outside|outsourced|vendor|sub|subcontract|external)$/i;
const FALSE = /^(n|no|false|0|inactive|retired|off|in-?house|internal)$/i;

function readBool(s: string): Read<boolean> {
  const t = clean(s);
  if (TRUE.test(t)) return ok(true);
  if (FALSE.test(t)) return ok(false);
  return bad(`is not yes or no ("${t.slice(0, 30)}")`);
}

/** Words a shop might write for each machine kind, most specific first. */
const KIND_WORDS: [RegExp, MachineKind][] = [
  [/5[- ]?ax|five[- ]?ax|5ax/, "mill_5axis"],
  [/mill[- ]?turn|multi[- ]?task|turn[- ]?mill/, "mill_turn"],
  [/swiss|sliding head/, "swiss"],
  [/\bedm\b|wire|sinker/, "edm"],
  [/water ?jet/, "waterjet"],
  [/plasma/, "plasma"],
  [/laser/, "laser"],
  [/press ?brake|brake|bend|form(ing)?\b/, "press_brake"],
  [/\bsaw|cut[- ]?off|band/, "saw"],
  [/weld|tig|mig/, "welding"],
  [/deburr|tumbl|vibratory/, "deburr"],
  [/inspect|\bcmm\b|\bqc\b|quality/, "inspection"],
  [/lathe|turn|\bcnc lathe\b/, "lathe"],
  [/3[- ]?ax|three[- ]?ax|\bvmc\b|\bhmc\b|mill|machining cent(er|re)|router/, "mill_3axis"],
];

export function readMachineKind(s: string): Read<MachineKind> {
  const t = clean(s).toLowerCase().replace(/_/g, " ");
  const exact = MACHINE_KINDS.find((k) => k === t.replace(/ /g, "_"));
  if (exact) return ok(exact);
  if (t === "other") return ok("other");
  for (const [re, kind] of KIND_WORDS) if (re.test(t)) return ok(kind);
  return ok("other", `kind "${clean(s).slice(0, 30)}" not recognised; saved as "other"`);
}

function readBasis(s: string): Read<MaterialPricing> {
  const t = clean(s).toLowerCase();
  if (/\b(lb|lbs|pound|weight|cwt|hundredweight)\b|per_lb/.test(t)) return ok("per_lb");
  if (/\b(ft|foot|feet|lf|lineal|linear|m|metre|meter|lm)\b|per_ft/.test(t)) return ok("per_ft");
  if (/stock|bar|sheet|plate|piece|each|\bea\b|length|stick|tube|per_stock/.test(t))
    return ok("per_stock");
  return bad(`is not "per lb", "per ft" or "per stock piece" ("${clean(s).slice(0, 30)}")`);
}

function readCell(col: Column, s: string, currency: string | null): Read<unknown> {
  switch (col.read) {
    case "text":
      return ok(clean(s).slice(0, 200));
    case "money":
      return readMoneyCell(s, currency);
    case "percent":
      return readPercentCell(s);
    case "real":
      return readReal(s);
    case "minutes":
      return readInt(s, "minutes");
    case "days":
      return readInt(s, "days", 1, 365);
    case "minutesFromHours":
      return readInt(s, "minutes", 60);
    case "daysFromWeeks":
      return readInt(s, "days", 7, 365);
    case "kind":
      return readMachineKind(s);
    case "basis":
      return readBasis(s);
    case "bool":
      return readBool(s);
    case "boolInverted": {
      const r = readBool(s);
      return r.ok ? ok(!r.value) : r;
    }
    case "vendor":
      return ok(clean(s).slice(0, 120));
  }
}

// ---------------------------------------------------------------------------------------------
// Sheet

const TOTAL_ROW = /^(sub-?)?totals?\b|^grand total/i;

/**
 * Reads one rate kind from a grid of cell text (a CSV, a paste, or one worksheet). Never throws.
 * `currency` is the shop's (shop_settings.currency, null is USD): amounts and money columns marked
 * in another currency are refused, never converted.
 */
export function readRateSheet(
  kind: RateImportKind,
  grid: Grid,
  currency: string | null = null,
): RateSheet {
  const empty: RateSheet = {
    kind,
    headerRow: null,
    columns: [],
    ignored: [],
    rows: [],
    errors: [],
    skipped: [],
    fatal: null,
  };
  let best: { r: number; m: Mapped } | null = null;
  for (let r = 0; r < Math.min(grid.length, 30); r++) {
    const m = mapHeader(kind, grid[r] ?? [], currency);
    if (m.hits > (best?.m.hits ?? 0)) best = { r, m };
  }
  if (!best) {
    const need = TEMPLATE_HEADERS[kind].slice(0, 3).join('", "');
    return {
      ...empty,
      fatal: `No header row found. The sheet needs a name column and a price column, for example "${need}".`,
    };
  }
  const { r: hr, m } = best;
  const headerCells = grid[hr] ?? [];
  const out: RateSheet = {
    ...empty,
    headerRow: hr + 1,
    columns: [...m.cols.entries()].map(([i, c]) => ({
      header: (headerCells[i] ?? "").trim(),
      field: c.field,
      label: c.label,
    })),
    ignored: m.ignored,
  };
  const nameCol = [...m.cols.entries()].find(([, c]) => c.field === "name")?.[0] ?? 0;
  const outsideCol = [...m.cols.values()].some((c) => c.field === "outsideService");
  const seen = new Map<string, number>();
  for (let r = hr + 1; r < grid.length; r++) {
    const cells = grid[r] ?? [];
    const rowNo = r + 1;
    if (cells.every((c) => clean(c) === "")) continue;
    const name = clean(cells[nameCol] ?? "");
    if (!name) {
      out.skipped.push({ row: rowNo, message: "no name in the name column" });
      continue;
    }
    if (TOTAL_ROW.test(name)) {
      out.skipped.push({ row: rowNo, message: `"${name.slice(0, 40)}" looks like a total row` });
      continue;
    }
    const key = nameKey(name);
    const first = seen.get(key);
    if (first !== undefined) {
      out.errors.push({ row: rowNo, message: `"${name}" is already on row ${first}` });
      continue;
    }
    seen.set(key, rowNo);
    const values: Record<string, unknown> = { name: name.slice(0, 120) };
    const warnings: string[] = [];
    const errs: string[] = [];
    for (const [i, col] of m.cols) {
      if (col.field === "name") continue;
      const cell = cells[i] ?? "";
      if (isBlankCell(cell)) continue;
      // A "Vendor" cell that says yes or no ("x", "in-house") is the outside-service flag, unless
      // the sheet has its own outside-service column.
      if (col.read === "vendor") {
        const flag = readBool(cell);
        if (flag.ok) {
          if (!outsideCol) values.outsideService = flag.value;
          continue;
        }
      }
      const res = readCell(col, cell, currency);
      if (!res.ok) errs.push(`${col.label}: ${res.error}`);
      else {
        values[col.field] = res.value;
        if (res.warning) warnings.push(`${col.label}: ${res.warning}`);
      }
    }
    if (kind === "materials" && values.pricingBasis === undefined) {
      const lb = values.pricePerLbCents !== undefined || values.pricePerCwtCents !== undefined;
      const stock = values.stockPriceCents !== undefined;
      const ft = values.pricePerFootCents !== undefined || values.pricePerMetreCents !== undefined;
      if (Number(lb) + Number(stock) + Number(ft) > 1)
        errs.push(
          'has more than one of a price per lb, a price per ft and a stock price: add a "Pricing basis" column (per lb, per ft or per stock) to say which one quotes use',
        );
      else if (lb) values.pricingBasis = "per_lb";
      else if (stock) values.pricingBasis = "per_stock";
      else if (ft) values.pricingBasis = "per_ft";
    }
    if (errs.length) {
      for (const e of errs) out.errors.push({ row: rowNo, message: e });
      continue;
    }
    out.rows.push({ row: rowNo, values: values as unknown as ImportValues, warnings });
  }
  if (out.rows.length + out.errors.length > MAX_RATE_IMPORT_ROWS) {
    out.fatal = `More than ${MAX_RATE_IMPORT_ROWS} rows. Split the sheet and import it in parts.`;
  } else if (out.rows.length === 0 && out.errors.length === 0) {
    out.fatal = "The header was found but no rows under it have a name.";
  }
  return out;
}

/** Names match ignoring case, spacing and punctuation runs: "6061-T6  Aluminum" = "6061-t6 aluminum". */
export function nameKey(s: string): string {
  return s.toLowerCase().replace(/\s+/g, " ").trim();
}

// ---------------------------------------------------------------------------------------------
// Plan: match to the card, merge, validate

type Existing = MachineDto | MaterialDto | FinishingOpDto;

export interface PlannedRow {
  row: number;
  name: string;
  action: "create" | "update";
  /** The existing rate this row replaces (update). */
  id?: string;
  /** The existing rate was retired; the import makes it active again. */
  reactivates?: boolean;
  /** Fields whose value changes (update), for the preview. */
  changes: string[];
  /** The full row to write, validated by the editor's own schema. */
  values: Record<string, unknown>;
  warnings: string[];
}
export interface RatePlan {
  rows: PlannedRow[];
  errors: RowProblem[];
}

const SCHEMAS: Record<RateImportKind, z.ZodType> = {
  machines: machineInputSchema,
  materials: materialInputSchema,
  "finishing-ops": finishingOpInputSchema,
};

const FIELD_LABELS: Record<string, string> = {
  kind: "Kind",
  hourlyRateCents: "Hourly rate",
  setupRateCents: "Setup rate",
  defaultSetupMinutes: "Setup minutes",
  removalRateIn3PerMin: "Removal rate",
  cutSpeedInPerMin: "Cut speed",
  pierceSeconds: "Pierce time",
  secondsPerBend: "Seconds per bend",
  secondsPerHole: "Seconds per hole",
  drillFeedInPerMin: "Drill feed",
  secondsPerTappedHole: "Seconds per tapped hole",
  peckDepthDiameters: "Peck depth",
  secondsPerPeck: "Seconds per peck",
  pricingBasis: "Pricing basis",
  pricePerLbCents: "Price per lb",
  densityLbPerIn3: "Density",
  sheetThicknessIn: "Sheet thickness",
  sheetWidthIn: "Sheet width",
  sheetLengthIn: "Sheet length",
  nestGapIn: "Nest gap",
  stockPriceCents: "Stock price",
  stockDescription: "Stock description",
  pricePerFootCents: "Price per ft",
  pricePerCwtCents: "Price per cwt",
  pricePerMetreCents: "Price per metre",
  cutAllowanceIn: "Cut allowance",
  barLengthIn: "Bar length",
  barRemnantIn: "Bar remnant",
  scrapBps: "Scrap %",
  minChargeCents: "Minimum charge",
  perPartCents: "Per part",
  lotChargeCents: "Lot charge",
  outsideService: "Outside service",
  vendor: "Vendor",
  supplierCode: "Supplier code",
  leadDays: "Lead days",
  active: "Active",
  name: "Name",
};

const REQUIRED_ON_CREATE: Record<RateImportKind, { field: string; message: string }[]> = {
  machines: [{ field: "hourlyRateCents", message: "a new machine needs an hourly rate" }],
  materials: [
    {
      field: "pricingBasis",
      message: "a new material needs a price per lb, a price per ft or a stock price",
    },
  ],
  "finishing-ops": [],
};

/**
 * Matches each row to the shop's current rates by name and validates the merged row. An imported
 * row is the shop's current price, so it also makes a retired rate active again unless the sheet
 * has an Active column that says otherwise.
 */
export function planRateImport(
  kind: RateImportKind,
  rows: { row: number; values: ImportValues; warnings?: string[] }[],
  existing: Existing[],
): RatePlan {
  const byName = new Map<string, Existing[]>();
  for (const e of existing) {
    const k = nameKey(e.name);
    byName.set(k, [...(byName.get(k) ?? []), e]);
  }
  const plan: RatePlan = { rows: [], errors: [] };
  const seen = new Set<string>();
  for (const r of rows) {
    const key = nameKey(r.values.name);
    if (seen.has(key)) {
      plan.errors.push({ row: r.row, message: `"${r.values.name}" appears twice in the import` });
      continue;
    }
    seen.add(key);
    const matches = byName.get(key) ?? [];
    if (matches.length > 1) {
      plan.errors.push({
        row: r.row,
        message: `the rate card has ${matches.length} rates named "${r.values.name}"; rename one in the editor first`,
      });
      continue;
    }
    const cur = matches[0];
    const warnings = [...(r.warnings ?? [])];
    const incoming: Record<string, unknown> = { ...r.values };
    if (incoming.active === undefined) incoming.active = true;
    if (kind === "materials") keepOneUnit(incoming);
    if (kind === "finishing-ops")
      vendorRules(incoming, cur as FinishingOpDto | undefined, warnings);
    let merged: Record<string, unknown>;
    if (cur) {
      const { id: _id, ...curFields } = cur as unknown as Record<string, unknown>;
      // Keep the name as the card spells it; the match ignored case and spacing.
      merged = { ...curFields, ...incoming, name: cur.name };
    } else {
      const missing = REQUIRED_ON_CREATE[kind].find((f) => incoming[f.field] === undefined);
      if (missing) {
        plan.errors.push({ row: r.row, message: `"${r.values.name}": ${missing.message}` });
        continue;
      }
      merged = incoming;
      // A kind is a label, not a price: a new machine from a sheet without one is "other", said so.
      if (kind === "machines" && merged.kind === undefined) {
        merged.kind = "other";
        warnings.push('no kind given; saved as "other" (change it in the editor)');
      }
    }
    const parsed = SCHEMAS[kind].safeParse(merged);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0] ?? "");
        plan.errors.push({
          row: r.row,
          message: `"${r.values.name}": ${FIELD_LABELS[field] ?? (field || "row")}: ${issue.message}`,
        });
      }
      continue;
    }
    const values = parsed.data as Record<string, unknown>;
    const changes = cur
      ? Object.keys(values).filter(
          (f) =>
            f !== "name" &&
            JSON.stringify(values[f]) !==
              JSON.stringify((cur as unknown as Record<string, unknown>)[f]),
        )
      : [];
    plan.rows.push({
      row: r.row,
      name: String(values.name),
      action: cur ? "update" : "create",
      ...(cur ? { id: cur.id } : {}),
      ...(cur && !cur.active && values.active === true ? { reactivates: true } : {}),
      changes: changes.map((f) => FIELD_LABELS[f] ?? f),
      values,
      warnings,
    });
  }
  return plan;
}

/**
 * A sheet's price in one unit replaces the card's price in the other: a row with a cwt price clears
 * the card's $/lb (and a $/lb clears the cwt), and the same for per metre and per foot. A row with
 * both is left as it is, for the schema to refuse.
 */
function keepOneUnit(v: Record<string, unknown>): void {
  const pairs: [string, string][] = [
    ["pricePerLbCents", "pricePerCwtCents"],
    ["pricePerFootCents", "pricePerMetreCents"],
  ];
  for (const [a, b] of pairs) {
    const hasA = v[a] !== undefined && v[a] !== null;
    const hasB = v[b] !== undefined && v[b] !== null;
    if (hasA && !hasB) v[b] = null;
    else if (hasB && !hasA) v[a] = null;
  }
}

/**
 * A vendor or supplier code belongs to an outside service, as in the editor (rate-card.tsx saves
 * them only for one). A row that names a vendor without saying whether the step goes out is an
 * outside service (said so); a row the sheet marks in-house drops the vendor and code it carries.
 */
function vendorRules(
  v: Record<string, unknown>,
  cur: FinishingOpDto | undefined,
  warnings: string[],
): void {
  const named = typeof v.vendor === "string" && v.vendor !== "";
  const coded = typeof v.supplierCode === "string" && v.supplierCode !== "";
  if (!named && !coded) return;
  const outside = v.outsideService ?? cur?.outsideService;
  if (outside === undefined || (v.outsideService === undefined && outside === false)) {
    v.outsideService = true;
    warnings.push(
      `${named ? `vendor "${v.vendor}"` : "a supplier code"} given, so saved as an outside service`,
    );
  } else if (outside === false) {
    delete v.vendor;
    delete v.supplierCode;
    warnings.push(
      `marked in-house, so its ${named && coded ? "vendor and supplier code are" : named ? "vendor is" : "supplier code is"} not saved`,
    );
  }
}

/** A CSV with the template's header and no rows, for "Download a blank sheet". */
export function templateCsv(kind: RateImportKind): string {
  return `${TEMPLATE_HEADERS[kind].join(",")}\r\n`;
}

// ---------------------------------------------------------------------------------------------
// Export: the card as a CSV this importer reads back unchanged

/**
 * Column headers of the export, in order: the template's columns plus the pricing basis and Active,
 * so an exported sheet, edited and imported again, updates exactly the rates it lists.
 */
export const EXPORT_HEADERS: Record<RateImportKind, string[]> = {
  machines: [...TEMPLATE_HEADERS.machines, "Active"],
  materials: ["Material", "Pricing basis", ...TEMPLATE_HEADERS.materials.slice(1), "Active"],
  "finishing-ops": [...TEMPLATE_HEADERS["finishing-ops"], "Active"],
};

const money = (c: number | null) => (c === null ? "" : (c / 100).toFixed(2));
/**
 * A number as plain decimal digits, never exponent form ("1.2345678e-7" -> "0.00000012345678"),
 * because readNumber refuses exponents. Every digit String(n) has is kept, so an exported value
 * reads back as the same number; a fixed number of decimals rounded small rates off.
 */
export function plainDecimal(n: number): string {
  const s = String(n);
  const m = /^(-?)(\d+)(?:\.(\d+))?e([+-]\d+)$/i.exec(s);
  if (!m) return s;
  const [, sign, int = "", frac = "", exp = "0"] = m;
  const digits = int + frac;
  const point = int.length + Number(exp);
  const body =
    point <= 0
      ? `0.${"0".repeat(-point)}${digits}`
      : point >= digits.length
        ? digits + "0".repeat(point - digits.length)
        : `${digits.slice(0, point)}.${digits.slice(point)}`;
  return sign + body;
}
const real = (n: number | null) => (n === null ? "" : plainDecimal(n));
const yesNo = (b: boolean) => (b ? "yes" : "no");
const int = (n: number | null) => (n === null ? "" : String(n));

/** One CSV field: quoted when needed; text a spreadsheet would run as a formula gets an apostrophe. */
export function csvField(v: string): string {
  const safe = /^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function exportCells(kind: RateImportKind, r: Existing): string[] {
  if (kind === "machines") {
    const m = r as MachineDto;
    return [
      m.name,
      m.kind,
      money(m.hourlyRateCents),
      money(m.setupRateCents),
      int(m.defaultSetupMinutes),
      real(m.removalRateIn3PerMin),
      real(m.cutSpeedInPerMin),
      real(m.pierceSeconds),
      real(m.secondsPerBend),
      real(m.secondsPerHole),
      real(m.drillFeedInPerMin),
      real(m.secondsPerTappedHole),
      real(m.peckDepthDiameters),
      real(m.secondsPerPeck),
      yesNo(m.active),
    ];
  }
  if (kind === "materials") {
    const m = r as MaterialDto;
    return [
      m.name,
      m.pricingBasis === "per_lb"
        ? "per lb"
        : m.pricingBasis === "per_ft"
          ? "per ft"
          : "per stock piece",
      money(m.pricePerLbCents),
      money(m.pricePerCwtCents),
      real(m.densityLbPerIn3),
      real(m.sheetThicknessIn),
      real(m.sheetWidthIn),
      real(m.sheetLengthIn),
      real(m.nestGapIn),
      money(m.stockPriceCents),
      m.stockDescription ?? "",
      money(m.pricePerFootCents),
      money(m.pricePerMetreCents),
      real(m.cutAllowanceIn),
      real(m.barLengthIn),
      real(m.barRemnantIn),
      `${real(m.scrapBps / 100)}%`,
      money(m.minChargeCents),
      yesNo(m.active),
    ];
  }
  const f = r as FinishingOpDto;
  return [
    f.name,
    money(f.perPartCents),
    money(f.lotChargeCents),
    yesNo(f.outsideService),
    f.vendor ?? "",
    f.supplierCode ?? "",
    int(f.leadDays),
    yesNo(f.active),
  ];
}

/**
 * The shop's current rates of one kind as a CSV (UTF-8 with a byte-order mark, so Excel shows
 * accented names), retired rates included and marked Active "no". Read back by readRateSheet and
 * planRateImport, an unedited export changes nothing. A blank cell (no setup rate, no lead days)
 * means "not set" and, like every blank cell on import, leaves that field as it is: clear such a
 * value in the editor.
 */
export function exportRateCsv(kind: RateImportKind, rows: Existing[]): string {
  const lines = [EXPORT_HEADERS[kind], ...rows.map((r) => exportCells(kind, r))];
  return `\uFEFF${lines.map((l) => l.map(csvField).join(",")).join("\r\n")}\r\n`;
}
