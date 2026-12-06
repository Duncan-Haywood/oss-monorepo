// Florida's Contractor's Final Payment Affidavit (Fla. Stat. § 713.06(3)(d)1), drafted from the job
// beside the claim of lien (services/payapps/fl-final-affidavit.ts,
// packages/lien-waivers/src/fl-final-affidavit.ts). The company, the owner, the final payment from
// the sent pay apps and a line per vendor on the job's subcontracts and purchase orders are filled
// in; each vendor's amount due is typed (or the line deleted when paid). Printing saves nothing.
// Crew plan and up, like the notices.
import type { FlFinalAffidavitDto } from "@shared/api/types";
import { formatCents } from "@shared/money";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api, downloadPost } from "../lib/api";
import { ErrorText } from "./error";

export function FlFinalAffidavitDraft(props: { base: string; savedKey: string }) {
  const { base, savedKey } = props;
  const url = `${base}/notices/fl/final-affidavit`;
  const q = useQuery({
    queryKey: ["notices", "fl-final-affidavit", url, savedKey],
    queryFn: () => api<FlFinalAffidavitDto>(url),
  });
  const o = q.data;
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!o) return;
    setValues(Object.fromEntries(o.notice.fields.map((f) => [f.key, o.prefill[f.key] ?? ""])));
  }, [o]);

  const print = useMutation({
    mutationFn: (sent: Record<string, string>) => {
      const fields: Record<string, string> = {};
      for (const [k, v] of Object.entries(sent)) if (v.trim()) fields[k] = v.trim();
      return downloadPost(
        `${base}/notices/fl/final-affidavit.pdf`,
        { fields },
        "florida-final-payment-affidavit.pdf",
      );
    },
  });

  if (q.error) return <ErrorText error={q.error} />;
  if (!o) return null;
  if (!o.enabled) {
    return (
      <p className="text-slate-600">
        The contractor's final payment affidavit, drafted from this job and printed as a PDF, comes
        with lien waivers and notices in the Crew plan and up.
      </p>
    );
  }
  const n = o.notice;
  return (
    <div className="grid gap-2 rounded border border-slate-200 p-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">Contractor's final payment affidavit · {n.citation}</p>
        <button type="button" className="btn w-auto" onClick={() => setOpen((v) => !v)}>
          {open ? "Hide the final payment affidavit" : "Draft the final payment affidavit"}
        </button>
      </div>
      {open && (
        <div className="grid gap-2">
          <p className="text-slate-600">
            For a contractor with a direct contract with the owner: give it to the owner when final
            payment is due, and at least 5 days before suing on your lien.{" "}
            {`Filled from the job: ${formatCents(o.outstandingCents)} unpaid on the sent pay apps plus ${formatCents(o.retainageHeldCents)} retainage held as the final payment`}
            {o.ownerFromJob ? ", the job's owner" : ", the party you bill as the owner (check it)"}
            {o.vendors.length > 0
              ? `, and a line for each of the ${o.vendors.length} vendors on this job's subcontracts and purchase orders. PayApps does not know what you have paid them: type the amount still due after each name, and delete the line of any vendor paid in full.`
              : ". No subcontracts or purchase orders are recorded on this job: list any lienor not paid in full, or type None."}{" "}
            It is sworn before a notary, so check every line.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {n.fields.map((f) => (
              <div key={f.key} className={f.type === "multiline" ? "sm:col-span-2" : ""}>
                <label htmlFor={`fl-final-${f.key}`} className="text-slate-600">
                  {f.label}
                  {f.required ? " *" : ""}
                </label>
                {f.type === "multiline" ? (
                  <textarea
                    id={`fl-final-${f.key}`}
                    className="input"
                    rows={Math.max(3, Math.min(10, o.vendors.length + 1))}
                    value={values[f.key] ?? ""}
                    placeholder={f.help}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                  />
                ) : (
                  <input
                    id={`fl-final-${f.key}`}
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
              onClick={() => print.mutate(values)}
            >
              Print the final payment affidavit (PDF)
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
