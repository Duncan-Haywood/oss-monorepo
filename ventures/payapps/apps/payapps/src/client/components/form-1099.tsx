// The year-end 1099-NEC worksheet on the Subs and suppliers page: what the company's job costs say it
// paid each sub in a calendar year, the subs at or over that year's threshold marked, and a CSV for
// the accountant or a 1099 filing service (src/shared/form-1099.ts, services/payapps/form-1099.ts).
import type { Form1099Dto } from "@shared/api/types";
import { form1099Csv } from "@shared/form-1099";
import { formatCents } from "@shared/money";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api, orgPath } from "../lib/api";
import { ErrorText } from "./error";

const dollars = (cents: number) => formatCents(cents).replace(/\.00$/, "");

/** "January 31, 2027"-style date for a YYYY-MM-DD. */
export function longDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** The line above the table: how many subs are at or over the threshold, and when the forms are due. */
export function summaryText(d: Form1099Dto): string {
  if (d.rows.length === 0) return `No subcontract costs with a sub named in ${d.year}.`;
  const subs = d.overThreshold === 1 ? "1 sub was" : `${d.overThreshold} subs were`;
  return `${subs} paid ${dollars(d.thresholdCents)} or more in subcontract costs in ${d.year}, by the costs on your jobs. 1099-NECs for ${d.year} are due to them and the IRS by ${longDate(d.dueDate)}.`;
}

function download(d: Form1099Dto) {
  const url = URL.createObjectURL(new Blob([form1099Csv(d)], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `1099-worksheet-${d.year}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function Form1099Section({ orgId }: { orgId: string }) {
  const [year, setYear] = useState<number | null>(null);
  const q = useQuery({
    queryKey: ["vendors-1099", orgId, year],
    queryFn: () =>
      api<Form1099Dto>(orgPath(orgId, `/vendors/1099${year === null ? "" : `?year=${year}`}`)),
  });
  return (
    <section id="1099" className="card space-y-2" aria-labelledby="form-1099-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="form-1099-title" className="text-lg font-semibold">
          Year-end 1099 list
        </h2>
        {q.data && (
          <div className="flex items-center gap-2 text-sm">
            <label htmlFor="form-1099-year">Year</label>
            <select
              id="form-1099-year"
              className="input w-auto"
              value={q.data.year}
              onChange={(e) => setYear(Number(e.target.value))}
            >
              {q.data.years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn"
              disabled={q.data.rows.length === 0}
              onClick={() => download(q.data)}
            >
              Download CSV
            </button>
          </div>
        )}
      </div>
      {q.error && <ErrorText error={q.error} />}
      {!q.data && !q.error && <p className="text-sm text-slate-500">Loading…</p>}
      {q.data && (
        <>
          <p className="text-sm text-slate-700">{summaryText(q.data)}</p>
          {q.data.thresholdIndexed && (
            <p className="text-xs text-amber-800">
              From 2027 the IRS adjusts the {dollars(q.data.thresholdCents)} threshold for
              inflation; check the figure for {q.data.year} before filing.
            </p>
          )}
          {q.data.unnamedSubcontractCents > 0 && (
            <p className="text-xs text-amber-800">
              {dollars(q.data.unnamedSubcontractCents)} of subcontract costs in {q.data.year} have
              no sub named, so no row counts them. Name the sub on those costs on the job-cost page.
            </p>
          )}
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="th">Sub</th>
                  <th className="th text-right">Subcontract costs</th>
                  <th className="th">1099-NEC?</th>
                  <th className="th text-right">Other costs</th>
                  <th className="th text-right">Jobs</th>
                </tr>
              </thead>
              <tbody>
                {q.data.rows.map((r) => (
                  <tr key={r.key}>
                    <td className="td align-top">
                      <div className="font-medium">{r.name}</div>
                      {r.alsoSavedAs.length > 0 && (
                        <div className="text-xs text-slate-600">
                          Also saved as {r.alsoSavedAs.map((n) => `“${n}”`).join(", ")}
                        </div>
                      )}
                    </td>
                    <td className="td text-right align-top tabular-nums">
                      {formatCents(r.subcontractCents)}
                    </td>
                    <td className="td align-top text-sm">
                      {r.overThreshold ? (
                        <span className="font-medium text-amber-900">
                          Likely, unless a corporation
                        </span>
                      ) : (
                        <span className="text-slate-500">
                          Under {dollars(q.data.thresholdCents)}
                        </span>
                      )}
                    </td>
                    <td className="td text-right align-top tabular-nums text-slate-600">
                      {r.otherCents ? formatCents(r.otherCents) : "—"}
                    </td>
                    <td className="td text-right align-top tabular-nums">{r.jobs}</td>
                  </tr>
                ))}
                {q.data.rows.length === 0 && (
                  <tr>
                    <td className="td text-slate-500" colSpan={5}>
                      Subcontract costs come from the job-cost page of each job: typed, pasted or
                      imported from QuickBooks, with the sub named.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-500">
            A worksheet to check, not the filing, and not tax advice. It adds the costs entered
            under Subcontract on your jobs by the date each was incurred; a 1099 counts what you
            paid in the year, so a December invoice paid in January belongs to next year. Payments
            to a corporation (the box ticked on its W-9) usually need no 1099-NEC, and payments by
            card or a payment app are reported on a 1099-K by the processor instead. Materials and
            equipment costs are shown but not counted. The CSV leaves the tax ID and address columns
            for the W-9s: PayApps never stores a tax ID. Your accountant has the final word.
          </p>
        </>
      )}
    </section>
  );
}
