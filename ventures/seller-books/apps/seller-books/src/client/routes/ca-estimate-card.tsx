// California quarterly estimated tax (Form 540-ES) on the estimated-tax page, from the federal projection
// the page already has (src/shared/ca-estimated-tax.ts works FTB's worksheet). The California figures
// (last year's California tax and AGI, withholding, dependents, payments sent) stay in this browser for
// now: they are not saved to the shop.
import { CA_RULES, caEstimate } from "@shared/ca-estimated-tax";
import type { Filing } from "@shared/estimated-tax";
import { useEffect, useState } from "react";
import { usd } from "../lib/api";
import { num } from "../lib/estimate-figures";

interface CaInputs {
  on: boolean;
  caAgi: string;
  itemized: string;
  dependents: string;
  extraPersonal: string;
  priorYearTax: string;
  priorYearAgi: string;
  withholding: string;
  paid: [string, string, string, string];
}

const EMPTY: CaInputs = {
  on: false,
  caAgi: "",
  itemized: "",
  dependents: "",
  extraPersonal: "",
  priorYearTax: "",
  priorYearAgi: "",
  withholding: "",
  paid: ["", "", "", ""],
};

const key = (orgId: string, year: number) => `seller-books:ca-estimate:${orgId}:${year}`;

function load(orgId: string, year: number): CaInputs {
  try {
    const raw = localStorage.getItem(key(orgId, year));
    if (raw) return { ...EMPTY, ...JSON.parse(raw) };
  } catch {
    // Private window or blocked storage: start empty.
  }
  return EMPTY;
}

const cents = (s: string) => {
  const n = num(s);
  return n == null ? null : Math.round(n * 100);
};
const count = (s: string) => {
  const n = num(s);
  return n == null ? 0 : Math.max(0, Math.min(20, Math.floor(n)));
};

export function CaliforniaCard(props: {
  orgId: string;
  year: number;
  filing: Filing;
  /** The federal projection's AGI in cents; null when there is no projection. */
  federalAgi: number | null;
  asOf: string;
}) {
  const { orgId, year, filing, federalAgi, asOf } = props;
  const [inputs, setInputs] = useState<CaInputs>(() => load(orgId, year));
  useEffect(() => setInputs(load(orgId, year)), [orgId, year]);
  const set = <K extends keyof CaInputs>(k: K, v: CaInputs[K]) =>
    setInputs((s) => {
      const next = { ...s, [k]: v };
      try {
        localStorage.setItem(key(orgId, year), JSON.stringify(next));
      } catch {
        // The page still works; it forgets on reload.
      }
      return next;
    });

  const onFile = CA_RULES[year] != null;
  const est =
    inputs.on && onFile && federalAgi != null
      ? caEstimate({
          year,
          filing,
          federalAgi,
          caAgi: cents(inputs.caAgi),
          itemized: cents(inputs.itemized),
          dependents: count(inputs.dependents),
          extraPersonal: count(inputs.extraPersonal),
          priorYearTax: cents(inputs.priorYearTax),
          priorYearAgi: cents(inputs.priorYearAgi),
          withholding: cents(inputs.withholding) ?? 0,
          paid: inputs.paid.map((p) => Math.max(0, cents(p) ?? 0)),
          asOf,
        })
      : null;

  const field = (
    label: string,
    k:
      | "caAgi"
      | "itemized"
      | "dependents"
      | "extraPersonal"
      | "priorYearTax"
      | "priorYearAgi"
      | "withholding",
    hint: string,
    placeholder = "$0",
  ) => (
    <label>
      <span className="label">{label}</span>
      <input
        className="input w-36"
        inputMode="decimal"
        placeholder={placeholder}
        value={inputs[k]}
        onChange={(ev) => set(k, ev.target.value)}
      />
      <span className="block text-xs text-stone-500">{hint}</span>
    </label>
  );

  return (
    <section className="card space-y-3" aria-labelledby="ca-estimate-heading">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="ca-estimate-heading" className="mr-auto font-medium">
          California estimated tax (Form 540-ES)
        </h2>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={inputs.on}
            onChange={(ev) => set("on", ev.target.checked)}
          />
          I live in California all year
        </label>
      </div>
      {inputs.on && !onFile && (
        <p className="text-sm text-stone-600">
          California's worksheet for {year} is not on file yet; {Object.keys(CA_RULES).join(", ")}{" "}
          is.
        </p>
      )}
      {inputs.on && onFile && federalAgi == null && (
        <p className="text-sm text-stone-600">
          No federal projection for {year} yet, so there is no AGI to start from.
        </p>
      )}
      {inputs.on && onFile && (
        <>
          <p className="text-xs text-stone-500">
            California splits the year 30% / 40% / 0% / 30%, not in quarters. These figures stay in
            this browser.
          </p>
          <div className="flex flex-wrap gap-4">
            {field("Last year's California tax", "priorYearTax", "Form 540 lines 48 + 61 + 62")}
            {field(
              "Last year's California AGI",
              "priorYearAgi",
              "Form 540 line 17: over $150,000 ($75,000 separate) means 110%",
            )}
            {field("California tax withheld", "withholding", "From wages, for the year")}
            {field(
              "California AGI, if different",
              "caAgi",
              "Blank: the federal AGI above",
              federalAgi != null ? usd(federalAgi) : "Federal AGI",
            )}
            {field("Itemized deductions", "itemized", "Blank: the California standard deduction")}
            {field("Dependents", "dependents", "$475 credit each", "0")}
            {field("Blind or 65+ (count)", "extraPersonal", "$153 credit each", "0")}
          </div>
        </>
      )}
      {est && (
        <>
          {est.noPaymentDue ? (
            <p className="text-sm">
              No California payment is due: the balance after withholding is {usd(est.balance)},
              under {filing === "mfs" ? "$250" : "$500"}.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="table table-stack">
                <thead>
                  <tr>
                    <th>Due</th>
                    <th className="num">Installment</th>
                    <th className="num">Paid toward it</th>
                    <th className="num">Still to pay</th>
                  </tr>
                </thead>
                <tbody>
                  {est.rows.map((r, i) => (
                    <tr key={r.due}>
                      <td className="whitespace-nowrap">
                        {r.due}
                        <span className="block text-xs text-stone-500">
                          {[30, 40, 0, 30][i]}%{r.amount === 0 ? ", none required" : ""}
                        </span>
                      </td>
                      <td data-label="Installment" className="num">
                        {usd(r.amount)}
                      </td>
                      <td data-label="Paid toward it" className="num">
                        <input
                          className="input w-24 text-right"
                          inputMode="decimal"
                          aria-label={`California payment sent for ${r.due}`}
                          placeholder="$0"
                          value={inputs.paid[i]}
                          onChange={(ev) => {
                            const paid = [...inputs.paid] as CaInputs["paid"];
                            paid[i] = ev.target.value;
                            set("paid", paid);
                          }}
                        />
                      </td>
                      <td data-label="Still to pay" className="num font-medium">
                        {usd(r.stillToPay)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <table className="table">
            <tbody>
              <tr>
                <td>California AGI</td>
                <td className="num">{usd(est.agi)}</td>
              </tr>
              <tr>
                <td>
                  {est.deductionKind === "standard" ? "Standard deduction" : "Itemized deductions"}
                </td>
                <td className="num">−{usd(est.deduction)}</td>
              </tr>
              <tr>
                <td>Taxable income</td>
                <td className="num">{usd(est.taxable)}</td>
              </tr>
              <tr>
                <td>Tax (2025 rate schedule, as FTB's 2026 worksheet says)</td>
                <td className="num">{usd(est.scheduleTax)}</td>
              </tr>
              <tr>
                <td>Exemption credits</td>
                <td className="num">−{usd(Math.min(est.exemptionCredits, est.scheduleTax))}</td>
              </tr>
              {est.behavioralHealthTax > 0 && (
                <tr>
                  <td>Behavioral Health Services Tax (1% over $1,000,000)</td>
                  <td className="num">{usd(est.behavioralHealthTax)}</td>
                </tr>
              )}
              <tr className="font-medium">
                <td>California tax, projected</td>
                <td className="num">{usd(est.tax)}</td>
              </tr>
              <tr>
                <td>90% of it</td>
                <td className="num">{usd(est.safeHarbor.current90)}</td>
              </tr>
              {est.safeHarbor.prior != null && (
                <tr>
                  <td>
                    {est.safeHarbor.priorPercent}% of last year's California tax
                    {est.safeHarbor.highIncome && (
                      <span className="block text-xs text-stone-500">
                        Not usable: California AGI of {filing === "mfs" ? "$500,000" : "$1,000,000"}{" "}
                        or more
                      </span>
                    )}
                  </td>
                  <td className="num">{usd(est.safeHarbor.prior)}</td>
                </tr>
              )}
              <tr>
                <td>Required this year, less withholding</td>
                <td className="num">{usd(est.balance)}</td>
              </tr>
            </tbody>
          </table>
          <p className="text-xs text-stone-500">
            {est.disclaimer} Pay at ftb.ca.gov/pay (Web Pay). Uneven income can annualize on form
            FTB 5805, which this page does not figure.
          </p>
          {est.warnings.map((w) => (
            <p key={w} className="text-sm text-accent-700">
              {w}
            </p>
          ))}
        </>
      )}
    </section>
  );
}
