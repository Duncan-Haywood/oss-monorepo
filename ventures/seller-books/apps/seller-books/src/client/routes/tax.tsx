// Schedule C worksheet, 1099-K threshold notes (with sources), a 1099-K checked against the books, and members.
import {
  type MemberRole,
  PLATFORM_LABELS,
  PLATFORMS,
  type Platform,
  ROLE_RANK,
} from "@shared/enums";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { EmptyRangeHint, useBooksSpan } from "../components/empty-range";
import {
  draftFrom,
  Form8829Fields,
  type Form8829Input,
  Form8829Lines,
  type Form8829Result,
  inputFrom,
  type PriorForm8829,
} from "../components/form-8829";
import {
  type PartIVLine,
  PartIVLines,
  PartIVStatement,
  type StatementVehicle,
  type Vehicle,
  VehiclePicker,
} from "../components/vehicle-card";
import { api, orgPath, usd } from "../lib/api";
import { apiUrl } from "../lib/base-path";
import { useOrgId } from "./org";
import { ErrorText, useMe } from "./public";

interface ScLine {
  line: string;
  label: string;
  amountCents: number | null;
  note?: string;
}

interface Worksheet {
  year: number;
  disclaimer: string;
  lines: ScLine[];
  partIII: ScLine[];
  otherExpenses: ScLine[];
  warnings: string[];
  businessMiles: number;
  mileagePricing: {
    cents: number | null;
    byRate: {
      from: string;
      to: string;
      cents: number;
      source: string | null;
      miles: number;
      amountCents: number;
    }[];
    unpricedMiles: number;
  } | null;
  homeOffice: HomeOffice | null;
  form8829?: Form8829Result | null;
  priorForm8829?: PriorForm8829 | null;
  /** Form 8995 lines 2, 3, 4 and 16 for this business (services/books/qbi-carryforward.ts). */
  form8995?: { lines: ScLine[]; source: "typed" | "books"; savedFigures: boolean };
  vehicle: Vehicle | null;
  /** Every vehicle entry saved for the year; absent on an older response. */
  vehicles?: Vehicle[];
  partIVStatement?: (StatementVehicle & { trips: number })[];
  partIV: { lines: PartIVLine[]; vehicle?: number; trips?: number };
  openingInventory: { booksCents: number; filedCents: number | null };
  unlinkedSales: {
    orders: number;
    lastDate: string;
    itemsOnHand: number;
    itemsOnHandCents: number;
  } | null;
  depreciation: Depreciation | null;
  donations: {
    items: {
      title: string;
      sku: string | null;
      acquiredDate: string;
      donatedDate: string;
      costCents: number;
      valueCents: number;
      fromOpening: boolean;
      deductibleCents: number;
    }[];
    costCents: number;
    openingCostCents: number;
    deductibleCents: number;
  } | null;
}

type DepMethod = "bonus" | "section_179" | "no_bonus";

interface DepRow {
  id: string;
  date: string;
  vendor: string | null;
  memo: string | null;
  amountCents: number;
  method: DepMethod;
  recoveryYears: 5 | 7 | null;
  businessUsePct: number;
  basisCents: number;
  section179Cents: number | null;
  bonusCents: number | null;
  macrsCents: number | null;
  totalCents: number | null;
  convention: "half-year" | "mid-quarter" | null;
  reason: string | null;
}

interface Depreciation {
  year: number;
  rows: DepRow[];
  section179ElectedCents: number;
  section179AllowedCents: number;
  section179CarryoverCents: number;
  otherCents: number;
  line13Cents: number;
}

const METHOD_LABEL: Record<DepMethod, string> = {
  bonus: "Bonus depreciation (the default)",
  section_179: "Section 179 (expense it this year)",
  no_bonus: "No bonus: depreciate over the years",
};

/** One piece of equipment over $2,500: its choice, saved on the expense, and this year's amounts. */
function DepreciationRow({ orgId, year, row }: { orgId: string; year: number; row: DepRow }) {
  const qc = useQueryClient();
  const [method, setMethod] = useState<DepMethod>(row.method);
  const [years, setYears] = useState(row.recoveryYears == null ? "" : String(row.recoveryYears));
  const [pct, setPct] = useState(String(row.businessUsePct));
  const placedThisYear = row.date.startsWith(String(year));
  const save = useMutation({
    mutationFn: () =>
      api(orgPath(orgId, `/expenses/${row.id}/depreciation`), {
        method: "PATCH",
        body: {
          method,
          recoveryYears: years ? Number(years) : null,
          businessUsePct: Math.round(Number(pct)),
        },
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["schedule-c", orgId, year] }),
  });
  const pctOk = Number.isInteger(Number(pct)) && Number(pct) >= 1 && Number(pct) <= 100;
  return (
    <tr data-testid="depreciation-row">
      <td className="align-top">
        <div>{row.date}</div>
        <div className="text-xs text-stone-500">
          {[row.vendor, row.memo].filter(Boolean).join(" · ") || "Equipment"}
        </div>
      </td>
      <td className="num align-top">{usd(row.amountCents)}</td>
      <td className="align-top">
        {placedThisYear ? (
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate();
            }}
          >
            <label>
              <span className="label">Treatment</span>
              <select
                className="input"
                value={method}
                onChange={(e) => setMethod(e.target.value as DepMethod)}
              >
                {(Object.keys(METHOD_LABEL) as DepMethod[]).map((m) => (
                  <option key={m} value={m}>
                    {METHOD_LABEL[m]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="label">Class</span>
              <select className="input" value={years} onChange={(e) => setYears(e.target.value)}>
                <option value="">Not chosen</option>
                <option value="5">5 years (computer, printer, camera)</option>
                <option value="7">7 years (shelving, furniture)</option>
              </select>
            </label>
            <label>
              <span className="label">Business use %</span>
              <input
                className="input w-20"
                inputMode="numeric"
                value={pct}
                onChange={(e) => setPct(e.target.value)}
              />
            </label>
            <button className="btn-secondary" type="submit" disabled={save.isPending || !pctOk}>
              Save
            </button>
            <ErrorText error={save.error} />
          </form>
        ) : (
          <span className="text-sm">
            Placed in service {row.date.slice(0, 4)}: {METHOD_LABEL[row.method].toLowerCase()},{" "}
            {row.recoveryYears ?? "?"}-year class, {row.businessUsePct}% business use (change it in
            that year's worksheet)
          </span>
        )}
        {row.reason && <p className="mt-1 text-xs text-accent-700">{row.reason}</p>}
      </td>
      <td className="num align-top">
        {row.totalCents == null ? (
          "—"
        ) : (
          <>
            {usd(row.totalCents)}
            <div className="text-xs text-stone-500">
              {[
                row.section179Cents ? `179 ${usd(row.section179Cents)}` : "",
                row.bonusCents ? `bonus ${usd(row.bonusCents)}` : "",
                row.macrsCents ? `MACRS ${usd(row.macrsCents)} (${row.convention})` : "",
              ]
                .filter(Boolean)
                .join(", ")}
            </div>
          </>
        )}
      </td>
    </tr>
  );
}

/** Form 4562, worked out for line 13 from the equipment over the de minimis limit. */
function DepreciationCard({
  orgId,
  year,
  dep,
}: {
  orgId: string;
  year: number;
  dep: Depreciation;
}) {
  return (
    <section className="card space-y-3 overflow-x-auto" data-testid="depreciation">
      <h2 className="font-medium">Line 13: equipment over $2,500 (Form 4562)</h2>
      <p className="text-sm text-stone-600">
        Equipment you keep and use is depreciated. Bonus depreciation applies unless you elect out:
        100% for equipment bought after January 19, 2025, less before. Section 179 is an election to
        expense the cost this year, up to your business income. With no bonus, the cost is spread
        over 5 or 7 years by the IRS MACRS tables (IRS Publication 946). Electing out of bonus
        applies to every item in a class for the year. Equipment you also use personally counts only
        at its business share. Which choice is best for you is a question for your preparer.
      </p>
      <table className="table">
        <thead>
          <tr className="text-left">
            <th className="font-normal">Bought</th>
            <th className="font-normal">Cost</th>
            <th className="font-normal">How it is depreciated</th>
            <th className="font-normal">{year}</th>
          </tr>
        </thead>
        <tbody>
          {dep.rows.map((r) => (
            <DepreciationRow
              key={`${r.id}-${r.method}-${r.recoveryYears}-${r.businessUsePct}`}
              orgId={orgId}
              year={year}
              row={r}
            />
          ))}
        </tbody>
      </table>
      <p className="text-sm">
        Line 13: <strong>{usd(dep.line13Cents)}</strong>
        {dep.section179CarryoverCents > 0 &&
          ` (${usd(dep.section179CarryoverCents)} of section 179 carries forward to ${year + 1})`}
      </p>
    </section>
  );
}

interface HomeOffice {
  officeSqft: number;
  homeSqft: number | null;
  months: number[];
  regular?: Form8829Input | null;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ALL_MONTHS = MONTHS.map((_, i) => i + 1);

/**
 * Line 30: the space, the whole home and the months, saved per tax year, by the simplified method or by
 * Form 8829 (the regular method, from the home's actual costs).
 */
function HomeOfficeCard({
  orgId,
  year,
  saved,
  result,
  prior,
}: {
  orgId: string;
  year: number;
  saved: HomeOffice | null;
  result: Form8829Result | null;
  prior: PriorForm8829 | null;
}) {
  const [method, setMethod] = useState<"simplified" | "regular">(
    saved?.regular ? "regular" : "simplified",
  );
  const [draft, setDraft] = useState(() => draftFrom(saved?.regular, prior));
  const qc = useQueryClient();
  const [office, setOffice] = useState(saved ? String(saved.officeSqft) : "");
  const [home, setHome] = useState(saved?.homeSqft != null ? String(saved.homeSqft) : "");
  const [months, setMonths] = useState<number[]>(saved?.months ?? ALL_MONTHS);
  const done = () => qc.invalidateQueries({ queryKey: ["schedule-c", orgId, year] });
  const save = useMutation({
    mutationFn: () =>
      api(orgPath(orgId, `/reports/home-office/${year}`), {
        method: "PUT",
        body: {
          officeSqft: Math.round(Number(office)),
          homeSqft: home.trim() ? Math.round(Number(home)) : null,
          months: method === "regular" ? ALL_MONTHS : months,
          regular: method === "regular" ? inputFrom(draft) : null,
        },
      }),
    onSuccess: done,
  });
  const remove = useMutation({
    mutationFn: () => api(orgPath(orgId, `/reports/home-office/${year}`), { method: "DELETE" }),
    onSuccess: done,
  });
  const toggle = (m: number) =>
    setMonths((ms) =>
      ms.includes(m) ? ms.filter((x) => x !== m) : [...ms, m].sort((a, b) => a - b),
    );
  return (
    <section className="card space-y-3" data-testid="home-office">
      <h2 className="font-medium">Line 30: business use of your home</h2>
      <div className="flex flex-wrap gap-4 text-sm" role="radiogroup" aria-label="Method">
        <label className="flex items-center gap-1">
          <input
            type="radio"
            name="home-office-method"
            checked={method === "simplified"}
            onChange={() => setMethod("simplified")}
          />
          Simplified method
        </label>
        <label className="flex items-center gap-1">
          <input
            type="radio"
            name="home-office-method"
            checked={method === "regular"}
            onChange={() => setMethod("regular")}
          />
          Form 8829 (actual costs)
        </label>
      </div>
      {method === "regular" ? (
        <p className="text-sm text-stone-600">
          Form 8829 takes the business share (business square feet over the whole home's) of the
          home's mortgage interest, taxes, insurance, rent, utilities and repairs, plus depreciation
          if you own it, held to line 29; what the limit cuts carries to next year. A space usually
          has to be used regularly and only for the business; storing your inventory counts even
          when the space is not only for the business, if your home is the business's only fixed
          location (Instructions for Form 8829). Depreciation you take lowers the home's basis when
          you sell it. Whether your space qualifies, and which method to use, is for you or your
          preparer.
        </p>
      ) : (
        <p className="text-sm text-stone-600">
          $5 a square foot of the space you use for the business, at most 300 square feet, for the
          months you used it, and never more than line 29. Nothing above that limit carries to next
          year under this method. A space usually has to be used regularly and only for the
          business; storing your inventory is an exception when your home is the business's only
          fixed location (IRS Publication 587). Whether your space qualifies, and whether Form
          8829's actual expenses would give more, is for you or your preparer.
        </p>
      )}
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <label>
          <span className="label">Business area (sq ft)</span>
          <input
            className="input w-32"
            inputMode="numeric"
            required
            value={office}
            onChange={(e) => setOffice(e.target.value)}
          />
        </label>
        <label>
          <span className="label">
            Whole home (sq ft{method === "regular" ? "" : ", optional"})
          </span>
          <input
            className="input w-32"
            inputMode="numeric"
            required={method === "regular"}
            value={home}
            onChange={(e) => setHome(e.target.value)}
          />
        </label>
        {method === "regular" && <Form8829Fields draft={draft} onChange={setDraft} prior={prior} />}
        {method === "simplified" && (
          <fieldset className="w-full">
            <legend className="label">
              Months used for the business (15 days or more that month)
            </legend>
            <div className="flex flex-wrap gap-3">
              {MONTHS.map((name, i) => (
                <label key={name} className="flex items-center gap-1 text-sm">
                  <input
                    type="checkbox"
                    checked={months.includes(i + 1)}
                    onChange={() => toggle(i + 1)}
                  />
                  {name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <button
          className="btn"
          type="submit"
          disabled={save.isPending || (method === "simplified" && months.length === 0)}
        >
          Save for {year}
        </button>
        {saved && (
          <button
            className="btn-secondary"
            type="button"
            disabled={remove.isPending}
            onClick={() => remove.mutate()}
          >
            Remove
          </button>
        )}
      </form>
      <ErrorText error={save.error ?? remove.error} />
      {result && saved?.regular && <Form8829Lines result={result} />}
    </section>
  );
}

/**
 * Line 35 is last year's line 41. The seller types in the figure from the return they filed for the year
 * before; the worksheet then uses it and warns when the books' own count on December 31 differs.
 */
function FiledOpeningForm({
  orgId,
  year,
  opening,
}: {
  orgId: string;
  year: number;
  opening: Worksheet["openingInventory"];
}) {
  const qc = useQueryClient();
  const prior = year - 1;
  const [amount, setAmount] = useState(
    opening.filedCents == null ? "" : (opening.filedCents / 100).toFixed(2),
  );
  const done = () => qc.invalidateQueries({ queryKey: ["schedule-c", orgId, year] });
  const save = useMutation({
    mutationFn: () =>
      api(orgPath(orgId, `/reports/filed-inventory/${prior}`), {
        method: "PUT",
        body: { closing: formNum(amount) },
      }),
    onSuccess: done,
  });
  const remove = useMutation({
    mutationFn: () =>
      api(orgPath(orgId, `/reports/filed-inventory/${prior}`), { method: "DELETE" }),
    onSuccess: done,
  });
  const parsed = formNum(amount);
  return (
    <form
      className="mt-3 flex flex-wrap items-end gap-3 border-t border-stone-200 pt-3"
      data-testid="filed-opening"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <p className="w-full text-sm text-stone-600">
        Line 35 should equal line 41 of your {prior} return. Your books show{" "}
        {usd(opening.booksCents)} on hand at December 31, {prior}. If you filed for {prior}, enter
        the line 41 you reported and the worksheet uses it, with a warning if the two differ.
      </p>
      <label>
        <span className="label">Line 41 on your {prior} return ($)</span>
        <input
          className="input w-36"
          inputMode="decimal"
          required
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </label>
      <button
        className="btn"
        type="submit"
        disabled={save.isPending || parsed == null || parsed < 0}
      >
        Save
      </button>
      {opening.filedCents != null && (
        <button
          className="btn-secondary"
          type="button"
          disabled={remove.isPending}
          onClick={() => remove.mutate()}
        >
          Remove
        </button>
      )}
      <ErrorText error={save.error ?? remove.error} />
    </form>
  );
}

/**
 * Business startup costs (section 195): one total paid before the business began (not stock, not equipment)
 * and the day it began. The worksheet deducts up to $5,000 that year and amortizes the rest over 180 months,
 * as Part V rows (shared/startup-costs.ts).
 */
function StartupCostsForm({ orgId }: { orgId: string }) {
  const qc = useQueryClient();
  const saved = useQuery({
    queryKey: ["startup-costs", orgId],
    queryFn: () =>
      api<{ total: number | null; began: string | null }>(orgPath(orgId, "/reports/startup-costs")),
  });
  const [total, setTotal] = useState<string | null>(null);
  const [began, setBegan] = useState<string | null>(null);
  const totalValue = total ?? (saved.data?.total == null ? "" : saved.data.total.toFixed(2));
  const beganValue = began ?? saved.data?.began ?? "";
  const done = () => {
    setTotal(null);
    setBegan(null);
    qc.invalidateQueries({ queryKey: ["startup-costs", orgId] });
    qc.invalidateQueries({ queryKey: ["schedule-c", orgId] });
  };
  const save = useMutation({
    mutationFn: () =>
      api(orgPath(orgId, "/reports/startup-costs"), {
        method: "PUT",
        body: { total: formNum(totalValue), began: beganValue },
      }),
    onSuccess: done,
  });
  const remove = useMutation({
    mutationFn: () => api(orgPath(orgId, "/reports/startup-costs"), { method: "DELETE" }),
    onSuccess: done,
  });
  const parsed = formNum(totalValue);
  return (
    <form
      className="mt-3 flex flex-wrap items-end gap-3 border-t border-stone-200 pt-3"
      data-testid="startup-costs"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <p className="w-full text-sm text-stone-600">
        Startup costs: what you spent before the business began on things like a course, market
        research, trips to find suppliers or an opening ad. Not stock (enter it as items or lots)
        and not equipment (enter it as an equipment expense). Up to $5,000 is deducted the year the
        business began, less anything over $50,000 in all; the rest is spread over 180 months from
        that month.
      </p>
      <label>
        <span className="label">Startup costs in all ($)</span>
        <input
          className="input w-36"
          inputMode="decimal"
          required
          value={totalValue}
          onChange={(e) => setTotal(e.target.value)}
        />
      </label>
      <label>
        <span className="label">Day the business began</span>
        <input
          className="input"
          type="date"
          required
          value={beganValue}
          onChange={(e) => setBegan(e.target.value)}
        />
      </label>
      <button
        className="btn"
        type="submit"
        disabled={save.isPending || parsed == null || parsed < 0 || !beganValue}
      >
        Save
      </button>
      {saved.data?.total != null && (
        <button
          className="btn-secondary"
          type="button"
          disabled={remove.isPending}
          onClick={() => remove.mutate()}
        >
          Remove
        </button>
      )}
      <ErrorText error={save.error ?? remove.error} />
    </form>
  );
}

function Lines({ lines }: { lines: ScLine[] }) {
  return (
    <table className="table">
      <tbody>
        {lines.map((l) => (
          <tr key={`${l.line}-${l.label}`}>
            <td className="w-14 font-mono text-xs text-stone-500">{l.line}</td>
            <td>
              {l.label}
              {l.note && <div className="text-xs text-stone-500">{l.note}</div>}
            </td>
            <td className="num">{usd(l.amountCents)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function ScheduleCPage() {
  const orgId = useOrgId();
  const [year, setYear] = useState(new Date().getFullYear());
  const role = useMe().data?.memberships.find((m) => m.orgId === orgId)?.role;
  const canEdit = role != null && (ROLE_RANK[role as MemberRole] ?? 0) >= ROLE_RANK.editor;
  const span = useBooksSpan(orgId);
  const [rate, setRate] = useState("");
  // The one rate saved with the year's estimated-tax figures (owner and admins save them; every member
  // reads the rate alone), filled in until the seller types their own, so this year's line 9 matches the
  // one an earlier-year carryover into a later Form 8829 is priced at (services/books/service.ts,
  // `priorForm8829Carryover`), whatever the member's role.
  const [rateTyped, setRateTyped] = useState(false);
  const savedRate = useQuery({
    queryKey: ["saved-mileage-rate", orgId, year],
    queryFn: () =>
      api<{ year: number; mileageRate: number | null }>(
        orgPath(orgId, `/reports/mileage-rate/${year}`),
      ),
    staleTime: Number.POSITIVE_INFINITY,
  });
  const savedMileageRate = savedRate.data?.mileageRate ?? null;
  useEffect(() => {
    if (!rateTyped) setRate(savedMileageRate == null ? "" : String(savedMileageRate));
  }, [rateTyped, savedMileageRate]);
  const rateParam =
    rate.trim() && Number.isFinite(Number(rate)) ? `&mileageRate=${Number(rate)}` : "";
  const q = useQuery({
    queryKey: ["schedule-c", orgId, year, rateParam],
    queryFn: () => api<Worksheet>(orgPath(orgId, `/reports/schedule-c?year=${year}${rateParam}`)),
  });
  const ws = q.data;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <h1 className="mr-auto text-2xl font-semibold">Schedule C worksheet</h1>
        <label>
          <span className="label">Tax year</span>
          <input
            className="input w-24"
            type="number"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          />
        </label>
        <label>
          <span className="label">One rate for every trip (¢/mile, optional)</span>
          <input
            className="input w-28"
            inputMode="decimal"
            placeholder="IRS by date"
            value={rate}
            onChange={(e) => {
              setRateTyped(true);
              setRate(e.target.value);
            }}
          />
          {!rateTyped && savedMileageRate != null && (
            <span className="block text-xs text-stone-500" data-testid="saved-mileage-rate">
              Saved with your {year} estimated-tax figures
            </span>
          )}
        </label>
        <a
          className="btn-secondary"
          href={apiUrl(orgPath(orgId, `/reports/schedule-c.csv?year=${year}${rateParam}`))}
        >
          Download CSV
        </a>
        <a
          className="btn-secondary"
          href={apiUrl(orgPath(orgId, `/reports/schedule-c.pdf?year=${year}${rateParam}`))}
          title="The worksheet laid out by Schedule C part, to print or hand to your preparer"
        >
          Download PDF
        </a>
        <a
          className="btn-secondary"
          href={apiUrl(
            orgPath(orgId, `/reports/sales-ledger.csv?from=${year}-01-01&to=${year}-12-31`),
          )}
          title="The sale-by-sale records behind lines 1 to 7, for your records or your accountant"
        >
          Sales ledger (CSV)
        </a>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-slate-600">Year-end records behind the worksheet:</span>
        <a
          className="btn-secondary"
          href={apiUrl(orgPath(orgId, `/reports/closing-inventory.csv?year=${year}`))}
          title="Every item on hand on December 31, at cost; the total is Part III line 41"
        >
          Closing inventory (CSV)
        </a>
        <a
          className="btn-secondary"
          href={apiUrl(orgPath(orgId, `/reports/mileage-log.csv?year=${year}${rateParam}`))}
          title="Every trip with its date, purpose, miles and rate; the totals are the business miles and line 9"
        >
          Mileage log (CSV)
        </a>
        <a
          className="btn-secondary"
          href={apiUrl(orgPath(orgId, `/reports/expenses.csv?year=${year}`))}
          title="Every expense for the year, with the worksheet line it lands on"
        >
          Expenses (CSV)
        </a>
        <a
          className="btn"
          href={apiUrl(orgPath(orgId, `/reports/year-end.zip?year=${year}${rateParam}`))}
          title="The worksheet (CSV and PDF), sales ledger, closing inventory, mileage log, expenses and QuickBooks journal for the year in one ZIP, with a README for your preparer"
        >
          Everything for your preparer (ZIP)
        </a>
      </div>
      <EmptyRangeHint
        orgId={orgId}
        from={`${year}-01-01`}
        to={`${year}-12-31`}
        rangeHasRows={span.data ? span.data.years.includes(year) : undefined}
        canEdit={canEdit}
        what="sales, charges, expenses or trips"
        onShowYear={setYear}
      />
      <p className="rounded-md border border-accent-100 bg-accent-100/50 p-3 text-sm text-accent-700">
        {ws?.disclaimer ?? "Worksheet only: not a tax return and not tax advice."} Line 9 prices
        each trip at the IRS standard mileage rate for business in force on the day it was driven
        (the rates table at{" "}
        <a
          className="underline"
          href="https://www.irs.gov/tax-professionals/standard-mileage-rates"
          target="_blank"
          rel="noreferrer"
        >
          irs.gov
        </a>
        , 2019 on; 2022 and 2026 changed on July 1). It applies only if you use the standard mileage
        rate for this car rather than actual expenses; type in one rate above to use it for every
        trip instead.
      </p>
      <ErrorText error={q.error} />
      {ws && (
        <>
          {ws.warnings.map((w) => (
            <p key={w} className="text-sm text-accent-700">
              {w}
            </p>
          ))}
          <section className="card">
            <h2 className="mb-2 font-medium">Parts I and II: income and expenses</h2>
            <Lines lines={ws.lines} />
          </section>
          {ws.depreciation && <DepreciationCard orgId={orgId} year={year} dep={ws.depreciation} />}
          <section className="card">
            <h2 className="mb-2 font-medium">Part III: cost of goods sold (inventory at cost)</h2>
            <Lines lines={ws.partIII} />
            {ws.unlinkedSales && ws.unlinkedSales.itemsOnHand > 0 && (
              <p className="mt-2 text-sm">
                Line 41 may be overstated by up to {usd(ws.unlinkedSales.itemsOnHandCents)}:{" "}
                <Link to="/o/$orgId/sales" params={{ orgId }} className="text-brand-700 underline">
                  link the{" "}
                  {ws.unlinkedSales.orders === 1 ? "sale" : `${ws.unlinkedSales.orders} sales`} with
                  no item
                </Link>{" "}
                to the stock they sold.
              </p>
            )}
            {ws.donations && (
              <div className="mt-3">
                <h3 className="text-sm font-medium">Donated stock (IRS Publication 526)</h3>
                <p className="text-xs text-slate-600">
                  Each item's cost is in line 42 above. Stock from opening inventory can instead be
                  a charitable deduction on Schedule A, of at most the smaller of its value and
                  cost; if you claim it, that amount comes out of line 35. Bought and donated this
                  year: no charitable deduction. Count each cost once.
                </p>
                <table className="mt-1 text-sm">
                  <thead>
                    <tr className="text-left">
                      <th className="pr-4 font-normal">Donated</th>
                      <th className="pr-4 font-normal">Item</th>
                      <th className="pr-4 font-normal">Cost</th>
                      <th className="pr-4 font-normal">Value</th>
                      <th className="font-normal">Most to deduct</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ws.donations.items.map((d) => (
                      <tr key={`${d.donatedDate}-${d.title}-${d.sku}-${d.acquiredDate}`}>
                        <td className="pr-4">{d.donatedDate}</td>
                        <td className="pr-4">
                          {d.title}
                          {d.sku && <span className="ml-1 text-xs text-slate-500">{d.sku}</span>}
                        </td>
                        <td className="pr-4">{usd(d.costCents)}</td>
                        <td className="pr-4">{usd(d.valueCents)}</td>
                        <td>{d.fromOpening ? usd(d.deductibleCents) : `none (bought ${year})`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <FiledOpeningForm
              key={`${year}-${ws.openingInventory.filedCents}`}
              orgId={orgId}
              year={year}
              opening={ws.openingInventory}
            />
          </section>
          <section className="card">
            <h2 className="mb-2 font-medium">Part IV: vehicle</h2>
            <PartIVLines lines={ws.partIV.lines} />
            {ws.mileagePricing && ws.mileagePricing.byRate.length > 0 && (
              <table className="mt-2 text-sm">
                <caption className="text-left text-slate-600">Line 9 by rate</caption>
                <thead>
                  <tr className="text-left">
                    <th className="pr-4 font-normal">Dates</th>
                    <th className="pr-4 font-normal">Miles</th>
                    <th className="pr-4 font-normal">Rate</th>
                    <th className="font-normal">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {ws.mileagePricing.byRate.map((g) => (
                    <tr key={`${g.from}-${g.cents}`}>
                      <td className="pr-4">
                        {g.source == null ? "Your rate" : `${g.from} to ${g.to} (${g.source})`}
                      </td>
                      <td className="pr-4">{g.miles.toFixed(1)}</td>
                      <td className="pr-4">{g.cents}¢</td>
                      <td>{usd(g.amountCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <PartIVStatement vehicles={ws.partIVStatement ?? []} />
            <VehiclePicker
              orgId={orgId}
              year={year}
              saved={ws.vehicles ?? (ws.vehicle ? [ws.vehicle] : [])}
              driven={[ws.partIV, ...(ws.partIVStatement ?? [])]
                .filter((p) => (p.trips ?? 0) > 0)
                .map((p) => p.vehicle ?? 1)}
            />
          </section>
          <HomeOfficeCard
            key={`${year}-${JSON.stringify(ws.homeOffice)}`}
            orgId={orgId}
            year={year}
            saved={ws.homeOffice}
            result={ws.form8829 ?? null}
            prior={ws.priorForm8829 ?? null}
          />
          <section className="card">
            <h2 className="mb-2 font-medium">Part V: other expenses</h2>
            {ws.otherExpenses.length > 0 ? (
              <Lines lines={ws.otherExpenses} />
            ) : (
              <p className="text-sm text-stone-600">None this year.</p>
            )}
            <StartupCostsForm orgId={orgId} />
          </section>
          {ws.form8995 && (
            <section className="card">
              <h2 className="mb-1 font-medium">Form 8995: qualified business income</h2>
              <p className="mb-2 text-sm text-stone-600">
                This business's lines on the QBI deduction form, and the loss to keep for next year.
                Lines 5 to 15 need the whole return; the{" "}
                <Link to="/o/$orgId/estimated-tax" params={{ orgId }} className="underline">
                  estimated-tax page
                </Link>{" "}
                works them out with your other income.
              </p>
              <Lines lines={ws.form8995.lines} />
            </section>
          )}
        </>
      )}
    </div>
  );
}

interface Note {
  jurisdiction: string;
  code: string;
  rule: string;
  years: string;
  url: string;
  quote: string;
  status: string;
  checkedOn: string;
  caveat?: string;
}

const STATUS_LABEL: Record<string, string> = {
  "official-excerpt": "Stated on the official page",
  "general-1099-rule": "State's general 1099 rule (1099-K not named)",
  unverified: "Unverified",
};

interface Reconciled {
  bases: { key: string; label: string; booksCents: number; differenceCents: number }[];
  closest: string;
  matches: boolean;
  months:
    | {
        month: string;
        booksOrders: number;
        booksCents: number;
        formCents: number | null;
        differenceCents: number | null;
      }[]
    | null;
  findings: string[];
  disclaimer: string;
}

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const formNum = (s: string) => {
  const v = Number(s.replace(/[$,\s]/g, ""));
  return s.trim() && Number.isFinite(v) ? v : null;
};

/** The figures typed from the form go to the server in the request body and are not kept. */
function Reconcile1099k() {
  const orgId = useOrgId();
  const [year, setYear] = useState(String(new Date().getFullYear() - 1));
  const [platform, setPlatform] = useState<Platform>("ebay");
  const [box1a, setBox1a] = useState("");
  const [box3, setBox3] = useState("");
  const [months, setMonths] = useState<string[]>(() => Array(12).fill(""));
  const run = useMutation({
    mutationFn: () => {
      const typed = months.map(formNum);
      return api<Reconciled>(orgPath(orgId, "/reports/1099k-reconcile"), {
        method: "POST",
        body: {
          year: Number(year),
          platform,
          box1a: formNum(box1a) ?? 0,
          months: typed.some((m) => m != null) ? typed : null,
          box3: formNum(box3),
        },
      });
    },
  });
  const r = run.data;
  return (
    <section className="card space-y-3" data-testid="reconcile-1099k">
      <h2 className="font-medium">Check a 1099-K against your books</h2>
      <p className="text-sm text-stone-600">
        Type the figures from one platform's form. The books' sales for that platform and year are
        added up three ways (item sales; plus shipping buyers paid; plus the sales tax the platform
        collected) and set against box 1a, then month by month if you type boxes 5a-5l. Nothing you
        type is saved.
      </p>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run.mutate();
        }}
      >
        <label>
          <span className="label">Tax year</span>
          <input
            className="input w-24"
            inputMode="numeric"
            value={year}
            onChange={(e) => setYear(e.target.value)}
          />
        </label>
        <label>
          <span className="label">Platform</span>
          <select
            className="input"
            value={platform}
            onChange={(e) => setPlatform(e.target.value as Platform)}
          >
            {PLATFORMS.map((p) => (
              <option key={p} value={p}>
                {PLATFORM_LABELS[p]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="label">Box 1a gross amount ($)</span>
          <input
            className="input w-36"
            inputMode="decimal"
            required
            value={box1a}
            onChange={(e) => setBox1a(e.target.value)}
          />
        </label>
        <label>
          <span className="label">Box 3 transactions</span>
          <input
            className="input w-28"
            inputMode="numeric"
            value={box3}
            onChange={(e) => setBox3(e.target.value)}
          />
        </label>
        <details className="w-full text-sm">
          <summary className="cursor-pointer">Boxes 5a-5l, by month (optional)</summary>
          <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {MONTH_SHORT.map((m, i) => (
              <label key={m}>
                <span className="label">{m}</span>
                <input
                  className="input w-full"
                  inputMode="decimal"
                  aria-label={`Box 5 ${m}`}
                  value={months[i]}
                  onChange={(e) =>
                    setMonths((prev) => prev.map((v, j) => (j === i ? e.target.value : v)))
                  }
                />
              </label>
            ))}
          </div>
        </details>
        <button className="btn" type="submit" disabled={run.isPending}>
          Compare
        </button>
      </form>
      <ErrorText error={run.error} />
      {r && (
        <div className="space-y-3">
          {/* Both tables stack on a phone (.table-stack): unstacked, the month table's Difference
              column sat past the card's edge at 390 px. */}
          <div className="overflow-x-auto">
            <table className="table table-stack" data-testid="reconcile-bases">
              <thead>
                <tr>
                  <th>Books total</th>
                  <th className="text-right">Books</th>
                  <th className="text-right">Form minus books</th>
                </tr>
              </thead>
              <tbody>
                {r.bases.map((b) => (
                  <tr key={b.key} className={b.key === r.closest ? "font-medium" : ""}>
                    <td>
                      {b.label}
                      {b.key === r.closest ? (r.matches ? " (matches)" : " (closest)") : ""}
                    </td>
                    <td className="num" data-label="Books">
                      {usd(b.booksCents)}
                    </td>
                    <td className="num" data-label="Form minus books">
                      {usd(b.differenceCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {r.months && (
            <div className="overflow-x-auto">
              <table className="table table-stack" data-testid="reconcile-months">
                <thead>
                  <tr>
                    <th>Month</th>
                    <th className="text-right">Orders</th>
                    <th className="text-right">Books</th>
                    <th className="text-right">Form</th>
                    <th className="text-right">Difference</th>
                  </tr>
                </thead>
                <tbody>
                  {r.months.map((m, i) => (
                    <tr key={m.month}>
                      <td>{MONTH_SHORT[i]}</td>
                      <td className="num" data-label="Orders">
                        {m.booksOrders}
                      </td>
                      <td className="num" data-label="Books">
                        {usd(m.booksCents)}
                      </td>
                      <td className="num" data-label="Form">
                        {m.formCents == null ? "" : usd(m.formCents)}
                      </td>
                      <td className="num" data-label="Difference">
                        {m.differenceCents == null ? "" : usd(m.differenceCents)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <ul className="list-disc space-y-1 pl-5 text-sm" data-testid="reconcile-findings">
            {r.findings.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
          <p className="text-xs text-stone-500">{r.disclaimer}</p>
        </div>
      )}
    </section>
  );
}

export function Form1099kPage() {
  const q = useQuery({
    queryKey: ["1099k"],
    queryFn: () =>
      api<{ federal: Note; states: Note[]; omitted: { code: string; reason: string }[] }>(
        "/api/reference/1099k",
      ),
  });
  const fees = useQuery({
    queryKey: ["fee-sources"],
    queryFn: () =>
      api<{ items: { platform: string; officialPages: string[]; note: string }[] }>(
        "/api/reference/fee-sources",
      ),
  });
  const card = (n: Note) => (
    <div key={n.code} className="card">
      <h3 className="font-medium">{n.jurisdiction}</h3>
      <p className="text-sm">{n.rule}</p>
      <p className="text-xs text-stone-500">{n.years}</p>
      <blockquote className="my-2 border-l-2 border-stone-300 pl-2 text-xs italic">
        “{n.quote}”
      </blockquote>
      {n.caveat && <p className="text-xs text-accent-700">{n.caveat}</p>}
      <p className="mt-1 text-xs">
        <a className="text-brand-700 underline" href={n.url} target="_blank" rel="noreferrer">
          Source
        </a>{" "}
        · {STATUS_LABEL[n.status] ?? n.status} · checked {n.checkedOn}
      </p>
    </div>
  );
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Form 1099-K notes</h1>
      <p className="text-sm text-stone-600">
        A 1099-K threshold only decides whether a platform sends a form. It does not change what you
        owe: your profit is reportable whether or not a form arrives, and these books are the record
        of it. Quotes were checked against excerpts of each official page on the date shown. Open
        the source before relying on it.
      </p>
      <Reconcile1099k />
      {q.data && (
        <>
          <section>
            <h2 className="mb-2 font-medium">Federal</h2>
            {card(q.data.federal)}
          </section>
          <section>
            <h2 className="mb-2 font-medium">States with their own reporting rule</h2>
            <div className="grid gap-3 md:grid-cols-2">{q.data.states.map(card)}</div>
            {q.data.omitted.map((o) => (
              <p key={o.code} className="mt-2 text-xs text-stone-500">
                Not listed: {o.code}. {o.reason}
              </p>
            ))}
          </section>
        </>
      )}
      <section className="card">
        <h2 className="mb-2 font-medium">Where fees come from</h2>
        <p className="mb-2 text-sm text-stone-600">
          Seller Books never estimates a fee from a rate: every fee is read from the platform's own
          report. The marketplaces publish their current fees here:
        </p>
        <ul className="space-y-1 text-sm">
          {fees.data?.items.map((f) => (
            <li key={f.platform}>
              <span className="font-medium">
                {PLATFORM_LABELS[f.platform as keyof typeof PLATFORM_LABELS]}
              </span>
              : {f.note}{" "}
              {f.officialPages.map((u) => (
                <a
                  key={u}
                  className="text-brand-700 underline"
                  href={u}
                  target="_blank"
                  rel="noreferrer"
                >
                  fee page
                </a>
              ))}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

interface MemberRow {
  id: string;
  name: string;
  email: string;
  role: string;
}

export function MembersPage() {
  const orgId = useOrgId();
  const qc = useQueryClient();
  const members = useQuery({
    queryKey: ["members", orgId],
    queryFn: () => api<{ items: MemberRow[] }>(orgPath(orgId, "/members")),
  });
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("editor");
  const invite = useMutation({
    mutationFn: () =>
      api<{ url: string; emailSent: boolean }>(orgPath(orgId, "/members/invitations"), {
        method: "POST",
        body: { email, role },
      }).then((r) => ({ ...r, email })),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(orgPath(orgId, `/members/${id}`), { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["members", orgId] }),
  });
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Members</h1>
      <section className="card">
        <table className="table">
          <tbody>
            {members.data?.items.map((m) => (
              <tr key={m.id}>
                <td>{m.name}</td>
                <td>{m.email}</td>
                <td>{m.role}</td>
                <td>
                  {m.role !== "owner" && (
                    <button
                      type="button"
                      className="text-xs text-red-700 underline"
                      onClick={() => remove.mutate(m.id)}
                    >
                      Remove
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <ErrorText error={remove.error} />
      </section>
      <form
        className="card flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          invite.mutate();
        }}
      >
        <input
          className="input max-w-xs"
          type="email"
          placeholder="Email to invite"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <select className="input max-w-36" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="viewer">Viewer</option>
          <option value="editor">Editor</option>
          <option value="admin">Admin</option>
        </select>
        <button className="btn" type="submit" disabled={invite.isPending}>
          Send invitation
        </button>
        <ErrorText error={invite.error} />
        {invite.data && (
          <p className="w-full text-sm" data-testid="invite-result">
            {invite.data.emailSent
              ? `Invitation emailed to ${invite.data.email}. If it doesn't arrive, send them this link yourself (valid 7 days, shown once): `
              : `No email was sent from here. Send this link to ${invite.data.email} yourself (valid 7 days, shown once): `}
            <code className="break-all">{invite.data.url}</code>
          </p>
        )}
        <p className="w-full text-xs text-slate-600">
          Inviting the same address again replaces its earlier invitation with a new link.
        </p>
      </form>
    </div>
  );
}
