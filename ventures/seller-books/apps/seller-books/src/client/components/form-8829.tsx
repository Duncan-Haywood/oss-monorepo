// Form 8829 (line 30 by the regular method) on the worksheet page: the fields the seller fills in, kept in the
// home office card's state and saved with it (routes/org/reports.ts, "/home-office/:year", `regular`), and the
// form's lines as the worksheet works them out (services/books/form-8829.ts).
import { usd } from "../lib/api";

export interface Form8829Input {
  itemizes: boolean;
  mortgageInterestCents: number;
  realEstateTaxesCents: number;
  insuranceCents: number;
  rentCents: number;
  repairsCents: number;
  utilitiesCents: number;
  otherCents: number;
  directRepairsCents: number;
  carryoverOperatingCents: number;
  carryoverDepreciationCents: number;
  depreciation: { basisCents: number; landCents: number; firstUsed: string } | null;
}

export interface F8829Line {
  line: string;
  label: string;
  direct?: number | null;
  indirect?: number | null;
  amount: number | null;
  unit?: "%" | "%3" | "sqft";
  note?: string;
}

export interface Form8829Result {
  lines: F8829Line[];
  line36Cents: number;
  simplifiedCents: number;
  carryoverOperatingCents: number;
  carryoverDepreciationCents: number;
}

/** The form's text fields: dollars as typed, so a half-typed amount is not lost on each keystroke. */
export type Form8829Draft = Record<
  Exclude<keyof Form8829Input, "itemizes" | "depreciation">,
  string
> & {
  itemizes: boolean;
  owns: boolean;
  basis: string;
  land: string;
  firstUsed: string;
};

const MONEY: { key: Exclude<keyof Form8829Input, "itemizes" | "depreciation">; label: string }[] = [
  { key: "mortgageInterestCents", label: "Mortgage interest (whole home)" },
  { key: "realEstateTaxesCents", label: "Real estate taxes (whole home)" },
  { key: "insuranceCents", label: "Homeowner's or renter's insurance" },
  { key: "rentCents", label: "Rent (if you rent)" },
  { key: "utilitiesCents", label: "Utilities (electric, gas, water, trash)" },
  { key: "repairsCents", label: "Repairs to the whole home" },
  { key: "directRepairsCents", label: "Repairs to the business space only" },
  { key: "otherCents", label: "Other home costs (HOA dues, security)" },
  { key: "carryoverOperatingCents", label: "Last year's Form 8829 line 43" },
  { key: "carryoverDepreciationCents", label: "Last year's Form 8829 line 44" },
];

const toDollars = (c: number | undefined) => (c ? (c / 100).toFixed(2) : "");
const toCents = (s: string) => {
  const n = Number(s.trim().replace(/[$,]/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
};

/**
 * An earlier year's Form 8829 lines 43 and 44, worked out from that year's books in the app
 * (services/books/form-8829-carryover.ts), for this year's lines 25 and 31.
 */
export interface PriorForm8829 {
  fromYear: number;
  operatingCents: number;
  depreciationCents: number;
  heldThrough: number[];
  /** Cents a mile that year's car expense was priced at (its saved estimated-tax rate); null = IRS by date. */
  mileageRateCents?: number | null;
}

/**
 * The form's fields from the saved entry. With none saved yet, lines 25 and 31 start from the earlier year's
 * carryover, so a seller who used Form 8829 last year does not have to look it up.
 */
export function draftFrom(
  saved: Form8829Input | null | undefined,
  prior?: PriorForm8829 | null,
): Form8829Draft {
  const d = Object.fromEntries(MONEY.map((m) => [m.key, toDollars(saved?.[m.key])])) as Record<
    (typeof MONEY)[number]["key"],
    string
  >;
  if (!saved && prior) {
    d.carryoverOperatingCents = toDollars(prior.operatingCents);
    d.carryoverDepreciationCents = toDollars(prior.depreciationCents);
  }
  return {
    ...d,
    itemizes: saved?.itemizes ?? false,
    owns: saved?.depreciation != null,
    basis: toDollars(saved?.depreciation?.basisCents),
    land: toDollars(saved?.depreciation?.landCents),
    firstUsed: saved?.depreciation?.firstUsed ?? "",
  };
}

export function inputFrom(d: Form8829Draft): Form8829Input {
  const money = Object.fromEntries(MONEY.map((m) => [m.key, toCents(d[m.key])])) as Record<
    (typeof MONEY)[number]["key"],
    number
  >;
  return {
    ...money,
    itemizes: d.itemizes,
    depreciation: d.owns
      ? { basisCents: toCents(d.basis), landCents: toCents(d.land), firstUsed: d.firstUsed }
      : null,
  };
}

export function Form8829Fields({
  draft,
  onChange,
  prior,
}: {
  draft: Form8829Draft;
  onChange: (d: Form8829Draft) => void;
  prior?: PriorForm8829 | null;
}) {
  const set = (patch: Partial<Form8829Draft>) => onChange({ ...draft, ...patch });
  const priorOp = prior ? toDollars(prior.operatingCents) : "";
  const priorDep = prior ? toDollars(prior.depreciationCents) : "";
  const differs =
    prior != null &&
    (toCents(draft.carryoverOperatingCents) !== prior.operatingCents ||
      toCents(draft.carryoverDepreciationCents) !== prior.depreciationCents);
  return (
    <div className="w-full space-y-3" data-testid="form-8829-fields">
      <p className="text-sm text-stone-600">
        Enter the whole home's costs for the year (or the months you used it for the business); the
        worksheet takes the business share by the square feet above. Leave a cost blank if you had
        none.
      </p>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={draft.itemizes}
          onChange={(e) => set({ itemizes: e.target.checked })}
        />
        I itemize deductions on Schedule A (mortgage interest and taxes then go on lines 10 and 11;
        with the standard deduction, lines 16 and 17)
      </label>
      <div className="flex flex-wrap gap-3">
        {MONEY.map((m) => (
          <label key={m.key}>
            <span className="label">{m.label}</span>
            <input
              className="input w-36"
              inputMode="decimal"
              value={draft[m.key]}
              onChange={(e) => set({ [m.key]: e.target.value } as Partial<Form8829Draft>)}
            />
          </label>
        ))}
      </div>
      {prior && (
        <p className="text-sm text-stone-600" data-testid="form-8829-prior">
          Your {prior.fromYear} Form 8829 here carries {usd(prior.operatingCents)} (line 43) and{" "}
          {usd(prior.depreciationCents)} (line 44) into this year
          {prior.heldThrough.length
            ? `, held through ${prior.heldThrough.join(", ")} by the simplified method`
            : ""}
          {prior.mileageRateCents != null
            ? ` (its car expense at the ${prior.mileageRateCents} cents a mile saved with your ${prior.fromYear} estimated-tax figures)`
            : ""}
          . If the return you filed shows other figures, type those in.{" "}
          {differs && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() =>
                set({ carryoverOperatingCents: priorOp, carryoverDepreciationCents: priorDep })
              }
            >
              Use {prior.fromYear}'s lines 43 and 44
            </button>
          )}
        </p>
      )}
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={draft.owns}
          onChange={(e) => set({ owns: e.target.checked })}
        />
        I own the home: work out its depreciation (Part III)
      </label>
      {draft.owns && (
        <div className="flex flex-wrap gap-3">
          <label>
            <span className="label">Home's cost or value, land included (smaller)</span>
            <input
              className="input w-40"
              inputMode="decimal"
              required
              value={draft.basis}
              onChange={(e) => set({ basis: e.target.value })}
            />
          </label>
          <label>
            <span className="label">Land's part of it</span>
            <input
              className="input w-36"
              inputMode="decimal"
              value={draft.land}
              onChange={(e) => set({ land: e.target.value })}
            />
          </label>
          <label>
            <span className="label">Month business use began</span>
            <input
              className="input w-40"
              type="month"
              required
              value={draft.firstUsed}
              onChange={(e) => set({ firstUsed: e.target.value })}
            />
          </label>
        </div>
      )}
    </div>
  );
}

function amountText(l: F8829Line) {
  if (l.direct !== undefined || l.indirect !== undefined) {
    return [l.direct ? `(a) ${usd(l.direct)}` : "", l.indirect ? `(b) ${usd(l.indirect)}` : ""]
      .filter(Boolean)
      .join(" ");
  }
  if (l.amount == null) return "";
  if (l.unit === "%") return `${(l.amount / 100).toFixed(2)}%`;
  if (l.unit === "%3") return `${(l.amount / 1000).toFixed(3)}%`;
  if (l.unit === "sqft") return `${l.amount} sq ft`;
  return usd(l.amount);
}

export function Form8829Lines({ result }: { result: Form8829Result }) {
  const better =
    result.line36Cents >= result.simplifiedCents ? "Form 8829" : "the simplified method";
  return (
    <div className="space-y-2" data-testid="form-8829-lines">
      <p className="text-sm">
        Line 30 by Form 8829: <strong>{usd(result.line36Cents)}</strong>. The simplified method
        would give {usd(result.simplifiedCents)} for the same space, so {better} gives more this
        year
        {result.carryoverOperatingCents + result.carryoverDepreciationCents > 0
          ? `, and Form 8829 carries ${usd(result.carryoverOperatingCents + result.carryoverDepreciationCents)} to next year`
          : ""}
        .
      </p>
      <details>
        <summary className="cursor-pointer text-sm">Form 8829, line by line</summary>
        <table className="table">
          <tbody>
            {result.lines
              .filter((l) => amountText(l) || l.note)
              .map((l) => (
                <tr key={l.line}>
                  <td className="w-14 font-mono text-xs text-stone-500">{l.line}</td>
                  <td>
                    {l.label}
                    {l.note && <div className="text-xs text-stone-500">{l.note}</div>}
                  </td>
                  <td className="num">{amountText(l)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
