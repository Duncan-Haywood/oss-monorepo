// Subcontractors' insurance: the certificates of insurance the company collects from its own
// lower-tier subs, typed from each ACORD 25 with today's status (src/shared/sub-certificates.ts),
// and the subcontracts on open jobs (typed on each job's cost page) with no current general
// liability or workers' compensation certificate. Editors add, change, archive and delete; every
// member reads. A request email per sub opens in the user's own email program. Also a one-line note
// on the Projects page while a gap is open. Below them, the subs' W-9s and licenses
// (components/sub-documents.tsx).

import type { ProjectDto, SubCertificateDto } from "@shared/api/types";
import { dayWord } from "@shared/day-word";
import { ROLE_RANK } from "@shared/enums";
import {
  INSURANCE_EXPIRING_DAYS,
  INSURANCE_KIND_LABELS,
  INSURANCE_KINDS,
  type InsuranceKind,
} from "@shared/insurance";
import { formatLimit, LIMIT_LABELS } from "@shared/insurance-requirements";
import { centsToDecimal } from "@shared/money";
import {
  certificateRequestEmail,
  type SubCertificateGap,
  vendorKey,
} from "@shared/sub-certificates";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { Fragment, useState } from "react";
import { AttachmentsPanel } from "../components/attachments";
import { subCertificatesQuery } from "../components/compliance-alerts";
import { ErrorText } from "../components/error";
import { parseLimit } from "../components/insurance-requirements";
import { KnownVendorHint } from "../components/known-vendor";
import { meQuery } from "../components/layout";
import { SubDocumentsSection } from "../components/sub-documents";
import { api, orgPath } from "../lib/api";

// The dashboard note and the shared query live with the other compliance alerts, so the org page
// does not download this page; re-exported for the places that import them from here.
export { SubInsuranceAlert, subCertificatesQuery } from "../components/compliance-alerts";

interface Form {
  vendor: string;
  email: string;
  kind: InsuranceKind;
  label: string;
  carrier: string;
  policyNumber: string;
  projectId: string;
  effectiveOn: string;
  expiresOn: string;
  additionalInsured: boolean;
  waiverOfSubrogation: boolean;
  primaryNoncontributory: boolean;
  each: string;
  aggregate: string;
  notes: string;
}

const EMPTY: Form = {
  vendor: "",
  email: "",
  kind: "general_liability",
  label: "",
  carrier: "",
  policyNumber: "",
  projectId: "",
  effectiveOn: "",
  expiresOn: "",
  additionalInsured: false,
  waiverOfSubrogation: false,
  primaryNoncontributory: false,
  each: "",
  aggregate: "",
  notes: "",
};

export const subCertificateBody = (f: Form) => ({
  vendor: f.vendor.trim(),
  email: f.email.trim() || null,
  kind: f.kind,
  label: f.label.trim() || null,
  carrier: f.carrier.trim() || null,
  policyNumber: f.policyNumber.trim() || null,
  projectId: f.projectId || null,
  effectiveOn: f.effectiveOn || null,
  expiresOn: f.expiresOn,
  additionalInsured: f.additionalInsured,
  waiverOfSubrogation: f.waiverOfSubrogation,
  primaryNoncontributory: f.primaryNoncontributory,
  eachOccurrenceCents: parseLimit(f.each, LIMIT_LABELS[f.kind].each),
  aggregateCents: parseLimit(f.aggregate, LIMIT_LABELS[f.kind].aggregate),
  notes: f.notes.trim() || null,
});

const fromDto = (d: SubCertificateDto): Form => ({
  vendor: d.vendor,
  email: d.email ?? "",
  kind: d.kind,
  label: d.label ?? "",
  carrier: d.carrier ?? "",
  policyNumber: d.policyNumber ?? "",
  projectId: d.projectId ?? "",
  effectiveOn: d.effectiveOn ?? "",
  expiresOn: d.expiresOn,
  additionalInsured: d.additionalInsured,
  waiverOfSubrogation: d.waiverOfSubrogation,
  primaryNoncontributory: d.primaryNoncontributory,
  each: d.eachOccurrenceCents === null ? "" : centsToDecimal(d.eachOccurrenceCents),
  aggregate: d.aggregateCents === null ? "" : centsToDecimal(d.aggregateCents),
  notes: d.notes ?? "",
});

function statusText(d: Pick<SubCertificateDto, "status" | "daysLeft">): string {
  if (d.status === "expired") {
    return d.daysLeft === 0 ? "Expires today" : `Expired ${dayWord(-d.daysLeft)} ago`;
  }
  if (d.status === "expiring") return `Expires in ${d.daysLeft} day${d.daysLeft === 1 ? "" : "s"}`;
  return "Current";
}

const STATUS_CLASS: Record<SubCertificateDto["status"], string> = {
  expired: "bg-red-100 text-red-800",
  expiring: "bg-amber-100 text-amber-900",
  current: "bg-emerald-100 text-emerald-800",
};

const GAP_LABEL: Record<SubCertificateGap["problem"], string> = {
  missing: "None on file",
  expired: "Expired",
  short: "Below requirements",
  expiring: "Expiring",
};

export function CertificateForm({
  initial,
  submitLabel,
  pending,
  vendors,
  subcontractVendors,
  jobs,
  onSubmit,
  onCancel,
}: {
  initial: Form;
  submitLabel: string;
  pending: boolean;
  vendors: string[];
  /** The open subcontracts' own spellings (the certificate gaps are worked from these). */
  subcontractVendors: string[];
  jobs: ProjectDto[];
  onSubmit: (f: Form) => void;
  onCancel?: () => void;
}) {
  const [f, setF] = useState<Form>(initial);
  const text = (
    key: "vendor" | "email" | "label" | "carrier" | "policyNumber" | "notes",
    label: string,
    props: Record<string, string> = {},
  ) => (
    <label className="block text-sm">
      <span className="text-slate-600">{label}</span>
      <input
        className="input"
        value={f[key]}
        onChange={(e) => setF({ ...f, [key]: e.target.value })}
        {...props}
      />
    </label>
  );
  const date = (key: "effectiveOn" | "expiresOn", label: string, required = false) => (
    <label className="block text-sm">
      <span className="text-slate-600">{label}</span>
      <input
        className="input"
        type="date"
        required={required}
        value={f[key]}
        onChange={(e) => setF({ ...f, [key]: e.target.value })}
      />
    </label>
  );
  const listId = `sub-vendors-${submitLabel.replace(/\W/g, "")}`;
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(f);
      }}
    >
      {text("vendor", "Subcontractor", { list: listId, required: "true" })}
      <datalist id={listId}>
        {vendors.map((v) => (
          <option key={v} value={v} />
        ))}
      </datalist>
      <KnownVendorHint
        typed={f.vendor}
        known={subcontractVendors}
        where="On your subcontracts"
        onUse={(name) => setF({ ...f, vendor: name })}
      />
      <label className="block text-sm">
        <span className="text-slate-600">Coverage</span>
        <select
          className="input"
          value={f.kind}
          onChange={(e) => setF({ ...f, kind: e.target.value as InsuranceKind })}
        >
          {INSURANCE_KINDS.map((k) => (
            <option key={k} value={k}>
              {INSURANCE_KIND_LABELS[k]}
            </option>
          ))}
        </select>
      </label>
      {f.kind === "other" && text("label", "Name (e.g. Inland marine)")}
      <label className="block text-sm">
        <span className="text-slate-600">Job</span>
        <select
          className="input"
          value={f.projectId}
          onChange={(e) => setF({ ...f, projectId: e.target.value })}
        >
          <option value="">Every job (blanket certificate)</option>
          {jobs.map((j) => (
            <option key={j.id} value={j.id}>
              {j.name}
            </option>
          ))}
        </select>
      </label>
      {text("carrier", "Insurer (optional)")}
      {text("policyNumber", "Policy number (optional)")}
      <div className="grid grid-cols-2 gap-2">
        {date("effectiveOn", "Effective (optional)")}
        {date("expiresOn", "Expires", true)}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-sm">
          <span className="text-slate-600">{LIMIT_LABELS[f.kind].each} (optional, $)</span>
          <input
            className="input"
            inputMode="decimal"
            value={f.each}
            onChange={(e) => setF({ ...f, each: e.target.value })}
          />
        </label>
        <label className="block text-sm">
          <span className="text-slate-600">{LIMIT_LABELS[f.kind].aggregate} (optional, $)</span>
          <input
            className="input"
            inputMode="decimal"
            value={f.aggregate}
            onChange={(e) => setF({ ...f, aggregate: e.target.value })}
          />
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={f.additionalInsured}
          onChange={(e) => setF({ ...f, additionalInsured: e.target.checked })}
        />
        Names you as additional insured
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={f.waiverOfSubrogation}
          onChange={(e) => setF({ ...f, waiverOfSubrogation: e.target.checked })}
        />
        Waiver of subrogation
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={f.primaryNoncontributory}
          onChange={(e) => setF({ ...f, primaryNoncontributory: e.target.checked })}
        />
        Primary and non-contributory
      </label>
      {text("email", "Email for renewals (optional)", { type: "email" })}
      {text("notes", "Notes (optional)")}
      <div className="flex gap-2">
        <button type="submit" className="btn" disabled={pending}>
          {submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

/** A mailto link asking one sub for every coverage it is missing, expired or expiring. */
export function requestMailto(
  vendor: string,
  gaps: SubCertificateGap[],
  items: SubCertificateDto[],
  company: string,
): string {
  const key = vendorKey(vendor);
  const mine = gaps.filter((g) => vendorKey(g.vendor) === key);
  const email = items.find((c) => vendorKey(c.vendor) === key && c.email)?.email ?? "";
  const { subject, body } = certificateRequestEmail({
    company,
    vendor,
    items: mine.map((g) => ({
      kind: g.kind,
      projectName: g.projectName,
      expiresOn: g.expiresOn,
      requirement: g.requirement,
    })),
  });
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function GapsSection({
  gaps,
  items,
  company,
}: {
  gaps: SubCertificateGap[];
  items: SubCertificateDto[];
  company: string;
}) {
  const vendors: string[] = [];
  const seen = new Set<string>();
  for (const g of gaps) {
    const k = vendorKey(g.vendor);
    if (!seen.has(k)) {
      seen.add(k);
      vendors.push(g.vendor);
    }
  }
  return (
    <section className="card space-y-2 border-amber-300">
      <h2 className="font-semibold">Subs to chase ({vendors.length})</h2>
      <p className="text-sm text-slate-600">
        The subcontracts on your open jobs' cost pages, each checked for a current general liability
        and workers' compensation certificate from that sub (for that job, or a blanket one), and
        against any requirement a job's insurance list marks "your subs too".
      </p>
      <ul className="divide-y divide-slate-200 text-sm">
        {vendors.map((v) => {
          const mine = gaps.filter((g) => vendorKey(g.vendor) === vendorKey(v));
          return (
            <li key={v} className="space-y-1 py-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-medium">{v}</span>
                <a className="underline" href={requestMailto(v, gaps, items, company)}>
                  Email a request
                </a>
              </div>
              <ul className="pl-4 text-slate-700">
                {mine.map((g) => (
                  <li key={`${g.projectId}-${g.kind}`}>
                    <span
                      className={`mr-2 rounded px-2 py-0.5 text-xs ${g.problem === "expiring" ? STATUS_CLASS.expiring : STATUS_CLASS.expired}`}
                    >
                      {GAP_LABEL[g.problem]}
                    </span>
                    {INSURANCE_KIND_LABELS[g.kind]}, {g.projectName}
                    {g.expiresOn ? ` (${g.expiresOn})` : ""}
                    {g.shortfalls && g.shortfalls.length > 0 && (
                      <ul className="list-disc pl-5 text-slate-600">
                        {g.shortfalls.map((m) => (
                          <li key={m}>{m}</li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function SubInsurancePage() {
  const { orgId } = useParams({ from: "/orgs/$orgId/sub-insurance" });
  const qc = useQueryClient();
  const me = useQuery(meQuery);
  const membership = me.data?.memberships.find((m) => m.orgId === orgId);
  const canEdit = ROLE_RANK[membership?.role ?? "viewer"] >= ROLE_RANK.editor;
  const list = useQuery(subCertificatesQuery(orgId));
  const projects = useQuery({
    queryKey: ["projects", orgId],
    queryFn: () => api<{ items: ProjectDto[] }>(orgPath(orgId, "/projects")),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["sub-certificates", orgId] });
  const [editing, setEditing] = useState<string | null>(null);
  const [filesOpen, setFilesOpen] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  const base = orgPath(orgId, "/sub-certificates");

  const create = useMutation({
    mutationFn: (f: Form) =>
      api<SubCertificateDto>(base, { method: "POST", body: subCertificateBody(f) }),
    onSuccess: async () => {
      setFormKey((k) => k + 1);
      await refresh();
    },
  });
  const update = useMutation({
    // The form's body is built here, not at the call, so a limit typed wrong shows as the error.
    mutationFn: (v: {
      id: string;
      body: Record<string, unknown> | (() => Record<string, unknown>);
    }) =>
      api<SubCertificateDto>(`${base}/${encodeURIComponent(v.id)}`, {
        method: "PATCH",
        body: typeof v.body === "function" ? v.body() : v.body,
      }),
    onSuccess: async () => {
      setEditing(null);
      await refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`${base}/${encodeURIComponent(id)}`, { method: "DELETE" }),
    onSuccess: refresh,
  });

  const items = list.data?.items ?? [];
  const gaps = list.data?.gaps ?? [];
  const vendors = [...new Set([...(list.data?.vendors ?? []), ...items.map((c) => c.vendor)])].sort(
    (a, b) => a.localeCompare(b),
  );
  const jobs = (projects.data?.items ?? []).filter((p) => p.status === "active");
  const active = items.filter((c) => !c.archived);
  const archived = items.filter((c) => c.archived);
  const company = membership?.orgName ?? "";

  const row = (c: SubCertificateDto) =>
    editing === c.id ? (
      <tr key={c.id}>
        <td className="td" colSpan={4}>
          <CertificateForm
            initial={fromDto(c)}
            submitLabel="Save"
            pending={update.isPending}
            vendors={vendors}
            subcontractVendors={list.data?.vendors ?? []}
            jobs={jobs}
            onSubmit={(f) => update.mutate({ id: c.id, body: () => subCertificateBody(f) })}
            onCancel={() => setEditing(null)}
          />
        </td>
      </tr>
    ) : (
      <Fragment key={c.id}>
        <tr className={c.archived ? "text-slate-500" : ""}>
          <td className="td">
            <div className="font-medium">{c.vendor}</div>
            <div className="text-xs text-slate-500">
              {c.kind === "other" && c.label ? c.label : INSURANCE_KIND_LABELS[c.kind]}
              {c.carrier ? ` · ${c.carrier}` : ""}
              {c.policyNumber ? ` · ${c.policyNumber}` : ""}
              {c.additionalInsured ? " · additional insured" : ""}
              {c.waiverOfSubrogation ? " · waiver of subrogation" : ""}
              {c.primaryNoncontributory ? " · primary and non-contributory" : ""}
              {c.eachOccurrenceCents !== null
                ? ` · ${LIMIT_LABELS[c.kind].each.toLowerCase()} ${formatLimit(c.eachOccurrenceCents)}`
                : ""}
              {c.aggregateCents !== null
                ? ` · ${LIMIT_LABELS[c.kind].aggregate.toLowerCase()} ${formatLimit(c.aggregateCents)}`
                : ""}
            </div>
            {c.notes && <div className="text-xs text-slate-500">{c.notes}</div>}
          </td>
          <td className="td">{c.projectName ?? "Every job"}</td>
          <td className="td whitespace-nowrap">
            <div>{c.expiresOn}</div>
            {c.archived ? (
              <span className="text-xs">Archived</span>
            ) : (
              <span className={`rounded px-2 py-0.5 text-xs ${STATUS_CLASS[c.status]}`}>
                {statusText(c)}
              </span>
            )}
          </td>
          <td className="td whitespace-nowrap text-right">
            <span className="flex justify-end gap-2 text-sm">
              <button
                type="button"
                className="underline"
                aria-expanded={filesOpen === c.id}
                onClick={() => setFilesOpen(filesOpen === c.id ? null : c.id)}
              >
                {c.files.length
                  ? `Files (${c.files.length})`
                  : canEdit
                    ? "Add the PDF"
                    : "No files"}
              </button>
              {canEdit && (
                <>
                  <button type="button" className="underline" onClick={() => setEditing(c.id)}>
                    Edit
                  </button>
                  <button
                    type="button"
                    className="underline"
                    disabled={update.isPending}
                    onClick={() => update.mutate({ id: c.id, body: { archived: !c.archived } })}
                  >
                    {c.archived ? "Restore" : "Archive"}
                  </button>
                  <button
                    type="button"
                    className="underline text-red-700"
                    disabled={remove.isPending}
                    onClick={() => {
                      if (window.confirm(`Delete this certificate from ${c.vendor}?`))
                        remove.mutate(c.id);
                    }}
                  >
                    Delete
                  </button>
                </>
              )}
            </span>
          </td>
        </tr>
        {filesOpen === c.id && (
          <tr>
            <td className="td" colSpan={4}>
              <AttachmentsPanel
                base={orgPath(orgId, `/sub-certificates/${encodeURIComponent(c.id)}`)}
                holder="subCertificate"
                embedded
                onChanged={refresh}
              />
            </td>
          </tr>
        )}
      </Fragment>
    );

  const table = (rows: SubCertificateDto[]) => (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr>
            <th className="th">Subcontractor</th>
            <th className="th">Job</th>
            <th className="th">Expires</th>
            <th className="th" />
          </tr>
        </thead>
        <tbody>{rows.map(row)}</tbody>
      </table>
    </div>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <section className="card space-y-3">
          <div className="flex items-baseline justify-between">
            <h1 className="text-xl font-semibold">Subcontractors' insurance</h1>
            <Link to="/orgs/$orgId" params={{ orgId }} className="text-sm underline">
              Back to projects
            </Link>
          </div>
          <p className="text-sm text-slate-600">
            The certificates of insurance your own subs give you. A sub working without workers'
            compensation can put the claim on your policy, and your insurer's premium audit charges
            you for an uninsured sub's payroll, so check before you pay them. PayApps flags a
            certificate {INSURANCE_EXPIRING_DAYS} days before the expiry date you type and checks
            the subcontracts on your jobs' cost pages for one. It reads only what you type: it does
            not call the insurer. Your own certificates are on the{" "}
            <Link to="/orgs/$orgId/insurance" params={{ orgId }} className="underline">
              insurance page
            </Link>
            .
          </p>
          {list.isLoading && <p>Loading…</p>}
          <ErrorText error={list.error ?? update.error ?? remove.error} />
          {list.data && items.length === 0 && (
            <p className="rounded border border-dashed border-slate-300 p-3 text-sm text-slate-600">
              No certificates yet. Add the general liability and workers' compensation certificates
              from each sub working on an open job. A sub exempt from workers' compensation can be
              recorded with its state exemption certificate's expiry date and a note.
            </p>
          )}
          {active.length > 0 && table(active)}
          {archived.length > 0 && (
            <details>
              <summary className="cursor-pointer text-sm text-slate-600">
                Archived ({archived.length})
              </summary>
              {table(archived)}
            </details>
          )}
        </section>
        {gaps.length > 0 && <GapsSection gaps={gaps} items={items} company={company} />}
        <SubDocumentsSection
          orgId={orgId}
          canEdit={canEdit}
          company={company}
          certificateVendors={items.map((c) => c.vendor)}
          certificateEmails={items.map((c) => ({ vendor: c.vendor, email: c.email }))}
        />
      </div>
      {canEdit && (
        <section className="card space-y-2">
          <h2 className="font-semibold">Add a certificate</h2>
          <CertificateForm
            key={formKey}
            initial={EMPTY}
            submitLabel={create.isPending ? "Adding…" : "Add"}
            pending={create.isPending}
            vendors={vendors}
            subcontractVendors={list.data?.vendors ?? []}
            jobs={jobs}
            onSubmit={(f) => create.mutate(f)}
          />
          <ErrorText error={create.error} />
        </section>
      )}
    </div>
  );
}
