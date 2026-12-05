// The Texas lien affidavit (Tex. Prop. Code § 53.054), drafted from the job inside the Texas notice
// log's "Lien affidavit for unpaid work" box (services/payapps/tx-lien-affidavit.ts,
// packages/lien-waivers/src/tx-affidavit.ts). The company, the unpaid amount, the owner, the GC, the
// months of unpaid work and the notices of claim recorded as sent to the owner are filled in; the
// county and the legal description are typed. An original contractor leaves off the months and the
// notices; a homestead prints § 53.254(f)'s notice at the top. Printing saves nothing: the filing
// day is saved below it. Crew plan and up, like the notices.
//
// `retainage` draws the same form claiming unpaid retainage (§ 53.052(d)) under the notice log's
// "Retainage (§ 53.057)" box: the retainage held, every billed month, how and when the original
// contract ended, and the notices; no original-contractor choice (§ 53.052(d) is for the others).
import type { TxLienAffidavitDto } from "@shared/api/types";
import { formatCents } from "@shared/money";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api, downloadPost } from "../lib/api";
import { ErrorText } from "./error";

const ROWS: Record<string, number> = {
  owner: 3,
  originalContractEnded: 1,
  workDescription: 2,
  workMonths: 2,
  employedBy: 3,
  originalContractor: 3,
  propertyDescription: 3,
  claimant: 3,
  noticesSent: 4,
};

/** Items 3's months and 8's notices are asked only of a claimant other than an original contractor. */
const SUB_ONLY = new Set(["workMonths", "noticesSent"]);

export function TxLienAffidavitDraft(props: {
  base: string;
  savedKey: string;
  retainage?: boolean;
}) {
  const { base, savedKey } = props;
  const retainage = props.retainage === true;
  const url = `${base}/notices/tx/lien-affidavit${retainage ? "?kind=retainage" : ""}`;
  const idOf = (key: string) => `tx-${retainage ? "retainage-" : ""}affidavit-${key}`;
  const q = useQuery({
    queryKey: ["notices", "tx-lien-affidavit", url, savedKey],
    queryFn: () => api<TxLienAffidavitDto>(url),
  });
  const o = q.data;
  const [open, setOpen] = useState(false);
  const [homestead, setHomestead] = useState(false);
  const [original, setOriginal] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!o) return;
    setValues(Object.fromEntries(o.notice.fields.map((f) => [f.key, o.prefill[f.key] ?? ""])));
  }, [o]);

  // The values are read when the button is pressed, from the state the form shows (a closure over
  // an earlier render's values would print what was there before the last keystroke).
  const print = useMutation({
    mutationFn: (sent: {
      values: Record<string, string>;
      homestead: boolean;
      original: boolean;
    }) => {
      const fields: Record<string, string> = {};
      for (const [k, v] of Object.entries(sent.values)) {
        if (!retainage && sent.original && SUB_ONLY.has(k)) continue;
        if (v.trim()) fields[k] = v.trim();
      }
      return downloadPost(
        `${base}/notices/tx/lien-affidavit.pdf`,
        retainage
          ? { homestead: sent.homestead, retainage: true, fields }
          : { homestead: sent.homestead, fields },
        retainage ? "texas-retainage-lien-affidavit.pdf" : "texas-lien-affidavit.pdf",
      );
    },
  });

  if (q.error) return <ErrorText error={q.error} />;
  if (!o) return null;
  if (!o.enabled) {
    return (
      <p className="text-slate-600">
        The lien affidavit, drafted from this job and printed as a PDF, comes with lien waivers and
        notices in the Crew plan and up.
      </p>
    );
  }
  const n = o.notice;
  const fields = n.fields.filter((f) => retainage || !(original && SUB_ONLY.has(f.key)));
  return (
    <div className="grid gap-2 rounded border border-slate-200 p-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">
          {retainage ? "The retainage affidavit itself" : "The affidavit itself"} · {n.citation}
        </p>
        <button type="button" className="btn w-auto" onClick={() => setOpen((v) => !v)}>
          {open
            ? "Hide the affidavit"
            : retainage
              ? "Draft the retainage affidavit"
              : "Draft the affidavit"}
        </button>
      </div>
      {open && (
        <div className="grid gap-2">
          <p className="text-slate-600">
            {retainage
              ? `Filled from the job: ${formatCents(o.retainageHeldCents)} retainage held on its latest sent pay app, ${o.unpaidMonthCount} billed ${o.unpaidMonthCount === 1 ? "month" : "months"}`
              : `Filled from the job: ${formatCents(o.outstandingCents)} unpaid on its sent pay apps`}
            {retainage
              ? o.originalEndedOn
                ? ", the original contract's end saved above"
                : " (save the day the original contract ended above to fill how it ended)"
              : o.unpaidMonthCount > 0
                ? `, ${o.unpaidMonthCount} ${o.unpaidMonthCount === 1 ? "month" : "months"} of unpaid work`
                : ""}
            {`, ${o.ownerNoticeCount} ${o.ownerNoticeCount === 1 ? "notice" : "notices"} of claim recorded as sent to the owner`}
            . Check every line: the affiant swears to it before a notary. The county and the legal
            description are yours to type
            {o.location
              ? ` (the job's address on file is ${o.location}; an address alone may not be enough)`
              : ""}
            .
          </p>
          {!retainage && (
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={original}
                onChange={(e) => setOriginal(e.target.checked)}
              />
              <span>
                We contracted with the owner (we are the original contractor): leave off the months
                and the notices of claim
              </span>
            </label>
          )}
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={homestead}
              onChange={(e) => setHomestead(e.target.checked)}
            />
            <span>
              The property is the owner's homestead: print the § 53.254(f) notice at the top (and
              talk to a lawyer first; a homestead lien has more requirements)
            </span>
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            {fields.map((f) => (
              <div key={f.key} className={f.type === "multiline" ? "sm:col-span-2" : ""}>
                <label htmlFor={idOf(f.key)} className="text-slate-600">
                  {f.label}
                  {f.required ? " *" : ""}
                </label>
                {f.type === "multiline" ? (
                  <textarea
                    id={idOf(f.key)}
                    className="input"
                    rows={ROWS[f.key] ?? 2}
                    value={values[f.key] ?? ""}
                    placeholder={f.help}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                  />
                ) : (
                  <input
                    id={idOf(f.key)}
                    className="input"
                    type="text"
                    value={values[f.key] ?? ""}
                    title={f.help}
                    placeholder={f.help}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                  />
                )}
              </div>
            ))}
          </div>
          <div>
            <button
              type="button"
              className="btn w-auto"
              disabled={print.isPending}
              onClick={() => print.mutate({ values, homestead, original })}
            >
              Print the affidavit (PDF)
            </button>
          </div>
          {print.error && <ErrorText error={print.error} />}
          <ul className="list-disc pl-5 text-xs text-slate-600">
            {n.notes.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
