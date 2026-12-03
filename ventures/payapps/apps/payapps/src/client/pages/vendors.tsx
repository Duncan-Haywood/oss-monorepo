// /orgs/$orgId/vendors : the company's subs and suppliers, one row per company with every spelling
// saved on its jobs' purchase orders, subcontracts, costs and sub certificates and on its open
// estimates' bid lines; a company saved two ways is listed first and merged into one spelling here (services/payapps/vendors.ts).
import type { VendorDirectoryDto, VendorMergeResultDto } from "@shared/api/types";
import { formatCents } from "@shared/money";
import type { VendorGroup } from "@shared/vendor-spellings";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { ErrorText } from "../components/error";
import { Form1099Section } from "../components/form-1099";
import { api, orgPath } from "../lib/api";

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** "3 orders and subcontracts · 5 costs · 1 certificate": where a spelling or company is saved. */
export function usesText(u: {
  commitments: number;
  costs: number;
  certificates: number;
  bidLines?: number;
}): string {
  const parts: string[] = [];
  if (u.commitments)
    parts.push(plural(u.commitments, "order or subcontract", "orders and subcontracts"));
  if (u.costs) parts.push(plural(u.costs, "cost"));
  if (u.certificates) parts.push(plural(u.certificates, "certificate"));
  if (u.bidLines) parts.push(plural(u.bidLines, "line on an open bid", "lines on open bids"));
  return parts.join(" · ") || "not used";
}

/** What a merge did, for the line under the list. */
export function mergedText(r: VendorMergeResultDto): string {
  const rows = r.commitments + r.costs + r.certificates + r.bidLines;
  return `Merged ${r.merged.map((n) => `“${n}”`).join(", ")} into “${r.into}”: ${plural(rows, "saved row")} renamed (${usesText(r)}).`;
}

export function MergeForm({
  orgId,
  group,
  onDone,
}: {
  orgId: string;
  group: VendorGroup;
  onDone: (r: VendorMergeResultDto) => void;
}) {
  const [keep, setKeep] = useState(group.preferred);
  const merge = useMutation({
    mutationFn: () =>
      api<VendorMergeResultDto>(orgPath(orgId, "/vendors/merge"), {
        method: "POST",
        body: { into: keep, from: group.spellings.map((s) => s.name).filter((n) => n !== keep) },
      }),
    onSuccess: onDone,
  });
  return (
    <div className="mt-2 rounded border border-amber-300 bg-amber-50 p-2 text-sm">
      <p className="text-amber-900">
        Saved {group.spellings.length} ways, so the job-cost page, lower-tier waivers and
        certificate check can count it as {group.spellings.length} companies. Keep one spelling:
      </p>
      <fieldset className="mt-1 space-y-1">
        <legend className="sr-only">Spelling to keep for {group.preferred}</legend>
        {group.spellings.map((s) => (
          <label key={s.name} className="flex items-baseline gap-2">
            <input
              type="radio"
              name={`keep-${group.key}`}
              checked={keep === s.name}
              onChange={() => setKeep(s.name)}
            />
            <span className="font-medium">{s.name}</span>
            <span className="text-xs text-slate-600">{usesText(s)}</span>
          </label>
        ))}
      </fieldset>
      <button
        type="button"
        className="btn mt-2"
        disabled={merge.isPending}
        onClick={() => merge.mutate()}
      >
        {merge.isPending ? "Merging…" : `Merge into “${keep}”`}
      </button>
      {merge.error && <ErrorText error={merge.error} />}
    </div>
  );
}

export function VendorsPage() {
  const { orgId } = useParams({ from: "/orgs/$orgId/vendors" });
  const qc = useQueryClient();
  const [done, setDone] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["vendors", orgId],
    queryFn: () => api<VendorDirectoryDto>(orgPath(orgId, "/vendors")),
  });
  if (q.error) return <ErrorText error={q.error} />;
  if (!q.data) return <p className="text-sm text-slate-500">Loading…</p>;
  const d = q.data;
  const onDone = (r: VendorMergeResultDto) => {
    setDone(mergedText(r));
    void qc.invalidateQueries({ queryKey: ["vendors", orgId] });
  };
  return (
    <div className="space-y-4">
      <div>
        <Link to="/orgs/$orgId" params={{ orgId }} className="text-sm text-slate-600 underline">
          ← Projects
        </Link>
        <h1 className="text-2xl font-semibold">Subs and suppliers</h1>
        <p className="text-sm text-slate-600">
          Every sub and supplier on your jobs' purchase orders, subcontracts, costs and{" "}
          <Link to="/orgs/$orgId/sub-insurance" params={{ orgId }} className="underline">
            sub certificates
          </Link>
          , and on the lines of your open{" "}
          <Link to="/orgs/$orgId/estimates" params={{ orgId }} className="underline">
            estimates
          </Link>
          , one row per company. Names that differ only by case, punctuation, “&amp;” or a suffix
          such as “Inc.” or “LLC” are the same company.
          {d.duplicates > 0 &&
            ` ${plural(d.duplicates, "company is", "companies are")} saved under more than one spelling, listed first.`}
        </p>
        {!d.canEdit && d.duplicates > 0 && (
          <p className="mt-2 rounded border border-amber-300 bg-amber-50 p-2 text-sm text-amber-900">
            Merging spellings is in the Crew plan and up, with job costing.{" "}
            <Link to="/orgs/$orgId/billing" params={{ orgId }} className="underline">
              Plans
            </Link>
          </p>
        )}
      </div>
      {done && (
        <p role="status" className="rounded border border-emerald-300 bg-emerald-50 p-2 text-sm">
          {done}
        </p>
      )}
      <section className="card overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr>
              <th className="th">Company</th>
              <th className="th">Saved on</th>
              <th className="th text-right">Committed</th>
            </tr>
          </thead>
          <tbody>
            {d.groups.map((g) => (
              <tr key={g.key}>
                <td className="td align-top">
                  <div className="font-medium">{g.preferred}</div>
                  {g.spellings.length > 1 && !d.canEdit && (
                    <div className="text-xs text-amber-800">
                      Also saved as{" "}
                      {g.spellings
                        .slice(1)
                        .map((s) => `“${s.name}”`)
                        .join(", ")}
                    </div>
                  )}
                  {g.spellings.length > 1 && d.canEdit && (
                    <MergeForm
                      key={g.spellings.map((s) => s.name).join("|")}
                      orgId={orgId}
                      group={g}
                      onDone={onDone}
                    />
                  )}
                </td>
                <td className="td align-top text-sm text-slate-600">{usesText(g)}</td>
                <td className="td text-right align-top tabular-nums">
                  {g.committedCents ? formatCents(g.committedCents) : "—"}
                </td>
              </tr>
            ))}
            {d.groups.length === 0 && (
              <tr>
                <td className="td text-slate-500" colSpan={3}>
                  No subs or suppliers yet: they come from the purchase orders, subcontracts and
                  costs on a job's job-cost page, an estimate, a QuickBooks import, or a sub
                  certificate.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
      <p className="text-xs text-slate-500">
        Merging renames the saved purchase orders, subcontracts, costs and sub certificates, and the
        lines of draft and sent estimates; no amount or date changes. Won and lost estimates keep
        their lines as bid, and lower-tier waivers keep the name they were requested under.
      </p>
      <Form1099Section orgId={orgId} />
    </div>
  );
}
