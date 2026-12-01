// Subcontractors' W-9s and licenses, a section of the subcontractors' insurance page: the W-9 and
// contractor licenses each lower-tier sub sends (src/shared/sub-documents.ts has the rules), the
// open-job subs with no W-9 on file or a license that has lapsed, and a request email per sub that
// opens in the user's own email program. A W-9 keeps only its date: the sub's tax ID is never typed.
// Editors add, change, archive and delete; every member reads.
import type { SubDocumentDto, SubDocumentListDto } from "@shared/api/types";
import { vendorKey } from "@shared/sub-certificates";
import {
  licenseName,
  SUB_DOCUMENT_KIND_LABELS,
  SUB_DOCUMENT_KINDS,
  type SubDocumentGap,
  type SubDocumentKind,
  subDocumentRequestEmail,
} from "@shared/sub-documents";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useState } from "react";
import { api, orgPath } from "../lib/api";
import { ErrorText } from "./error";
import { KnownVendorHint } from "./known-vendor";

export const subDocumentsQuery = (orgId: string) => ({
  queryKey: ["sub-documents", orgId],
  queryFn: () => api<SubDocumentListDto>(orgPath(orgId, "/sub-documents")),
});

export interface SubDocumentForm {
  vendor: string;
  email: string;
  kind: SubDocumentKind;
  label: string;
  number: string;
  jurisdiction: string;
  receivedOn: string;
  expiresOn: string;
  notes: string;
}

const EMPTY: SubDocumentForm = {
  vendor: "",
  email: "",
  kind: "w9",
  label: "",
  number: "",
  jurisdiction: "",
  receivedOn: "",
  expiresOn: "",
  notes: "",
};

/** The request body: a W-9 sends no number, name, state or expiry, whatever was left in the form. */
export const subDocumentBody = (f: SubDocumentForm) => {
  const w9 = f.kind === "w9";
  return {
    vendor: f.vendor.trim(),
    kind: f.kind,
    email: f.email.trim() || null,
    label: w9 ? null : f.label.trim() || null,
    number: w9 ? null : f.number.trim() || null,
    jurisdiction: w9 ? null : f.jurisdiction.trim() || null,
    receivedOn: f.receivedOn || null,
    expiresOn: w9 ? null : f.expiresOn || null,
    notes: f.notes.trim() || null,
  };
};

const fromDto = (d: SubDocumentDto): SubDocumentForm => ({
  vendor: d.vendor,
  email: d.email ?? "",
  kind: d.kind,
  label: d.label ?? "",
  number: d.number ?? "",
  jurisdiction: d.jurisdiction ?? "",
  receivedOn: d.receivedOn ?? "",
  expiresOn: d.expiresOn ?? "",
  notes: d.notes ?? "",
});

const STATUS_CLASS: Record<SubDocumentDto["status"], string> = {
  expired: "bg-red-100 text-red-800",
  expiring: "bg-amber-100 text-amber-900",
  current: "bg-emerald-100 text-emerald-800",
  on_file: "bg-emerald-100 text-emerald-800",
};

export function statusText(d: Pick<SubDocumentDto, "status" | "daysLeft">): string {
  const days = d.daysLeft ?? 0;
  if (d.status === "expired") return days === 0 ? "Expires today" : "Expired";
  if (d.status === "expiring") return `Expires in ${days} day${days === 1 ? "" : "s"}`;
  if (d.status === "current") return "Current";
  return "On file";
}

/** A mailto link asking one sub for its W-9 and renewed licenses. */
export function documentRequestMailto(
  vendor: string,
  gaps: SubDocumentGap[],
  items: SubDocumentDto[],
  company: string,
  certificateEmails: { vendor: string; email: string | null }[] = [],
): string {
  const key = vendorKey(vendor);
  const mine = gaps.filter((g) => vendorKey(g.vendor) === key);
  const email =
    items.find((d) => vendorKey(d.vendor) === key && d.email)?.email ??
    certificateEmails.find((c) => vendorKey(c.vendor) === key && c.email)?.email ??
    "";
  const { subject, body } = subDocumentRequestEmail({ company, vendor, gaps: mine });
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function SubDocumentFormView({
  initial,
  submitLabel,
  pending,
  vendors,
  subcontractVendors,
  onSubmit,
  onCancel,
}: {
  initial: SubDocumentForm;
  submitLabel: string;
  pending: boolean;
  vendors: string[];
  subcontractVendors: string[];
  onSubmit: (f: SubDocumentForm) => void;
  onCancel?: () => void;
}) {
  const [f, setF] = useState<SubDocumentForm>(initial);
  const w9 = f.kind === "w9";
  const text = (
    key: "vendor" | "email" | "label" | "number" | "jurisdiction" | "notes",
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
  const date = (key: "receivedOn" | "expiresOn", label: string) => (
    <label className="block text-sm">
      <span className="text-slate-600">{label}</span>
      <input
        className="input"
        type="date"
        value={f[key]}
        onChange={(e) => setF({ ...f, [key]: e.target.value })}
      />
    </label>
  );
  const listId = `sub-doc-vendors-${submitLabel.replace(/\W/g, "")}`;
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
        <span className="text-slate-600">Document</span>
        <select
          className="input"
          value={f.kind}
          onChange={(e) => setF({ ...f, kind: e.target.value as SubDocumentKind })}
        >
          {SUB_DOCUMENT_KINDS.map((k) => (
            <option key={k} value={k}>
              {SUB_DOCUMENT_KIND_LABELS[k]}
            </option>
          ))}
        </select>
      </label>
      {w9 ? (
        <>
          <p className="text-xs text-slate-600">
            PayApps keeps only the date: never type the tax ID here. Keep the signed form itself
            somewhere secure.
          </p>
          {date("receivedOn", "Signed or received (optional)")}
        </>
      ) : (
        <>
          {text("label", "License name or class (optional, e.g. C-10 Electrical)")}
          <div className="grid grid-cols-2 gap-2">
            {text("number", "License number (optional)")}
            {text("jurisdiction", "State or board (optional)")}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {date("receivedOn", "Issued (optional)")}
            {date("expiresOn", "Expires (optional)")}
          </div>
        </>
      )}
      {text("email", "Email for requests (optional)", { type: "email" })}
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

/** The W-9s and licenses section: the list, the subs to chase and (for editors) the add form. */
export function SubDocumentsSection({
  orgId,
  canEdit,
  company,
  certificateVendors,
  certificateEmails,
}: {
  orgId: string;
  canEdit: boolean;
  company: string;
  /** Names already typed on sub certificates, for the vendor suggestions. */
  certificateVendors: string[];
  /** Renewal emails typed on sub certificates: a request for a W-9 goes to the same office. */
  certificateEmails: { vendor: string; email: string | null }[];
}) {
  const qc = useQueryClient();
  const list = useQuery(subDocumentsQuery(orgId));
  const refresh = () => qc.invalidateQueries({ queryKey: ["sub-documents", orgId] });
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const base = orgPath(orgId, "/sub-documents");
  const create = useMutation({
    mutationFn: (f: SubDocumentForm) =>
      api<SubDocumentDto>(base, { method: "POST", body: subDocumentBody(f) }),
    onSuccess: async () => {
      setFormKey((k) => k + 1);
      await refresh();
    },
  });
  const update = useMutation({
    mutationFn: (v: { id: string; body: Record<string, unknown> }) =>
      api<SubDocumentDto>(`${base}/${encodeURIComponent(v.id)}`, { method: "PATCH", body: v.body }),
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
  const subcontractVendors = list.data?.vendors ?? [];
  const vendors = [
    ...new Set([...subcontractVendors, ...certificateVendors, ...items.map((d) => d.vendor)]),
  ].sort((a, b) => a.localeCompare(b));
  const active = items.filter((d) => !d.archived);
  const archived = items.filter((d) => d.archived);
  const chase: string[] = [];
  for (const g of gaps) if (!chase.includes(g.vendor)) chase.push(g.vendor);

  const what = (d: SubDocumentDto) =>
    d.kind === "w9"
      ? `W-9${d.receivedOn ? `, signed ${d.receivedOn}` : ""}`
      : `${licenseName(d)}${d.number ? ` · No. ${d.number}` : ""}`;

  const row = (d: SubDocumentDto) =>
    editing === d.id ? (
      <tr key={d.id}>
        <td className="td" colSpan={3}>
          <SubDocumentFormView
            initial={fromDto(d)}
            submitLabel="Save"
            pending={update.isPending}
            vendors={vendors}
            subcontractVendors={subcontractVendors}
            onSubmit={(f) => update.mutate({ id: d.id, body: subDocumentBody(f) })}
            onCancel={() => setEditing(null)}
          />
        </td>
      </tr>
    ) : (
      <Fragment key={d.id}>
        <tr className={d.archived ? "text-slate-500" : ""}>
          <td className="td">
            <div className="font-medium">{d.vendor}</div>
            <div className="text-xs text-slate-500">{what(d)}</div>
            {d.notes && <div className="text-xs text-slate-500">{d.notes}</div>}
          </td>
          <td className="td whitespace-nowrap">
            {d.expiresOn && <div>{d.expiresOn}</div>}
            {d.archived ? (
              <span className="text-xs">Archived</span>
            ) : (
              <span className={`rounded px-2 py-0.5 text-xs ${STATUS_CLASS[d.status]}`}>
                {statusText(d)}
              </span>
            )}
          </td>
          <td className="td whitespace-nowrap text-right">
            {canEdit && (
              <span className="flex justify-end gap-2 text-sm">
                <button type="button" className="underline" onClick={() => setEditing(d.id)}>
                  Edit
                </button>
                <button
                  type="button"
                  className="underline"
                  disabled={update.isPending}
                  onClick={() => update.mutate({ id: d.id, body: { archived: !d.archived } })}
                >
                  {d.archived ? "Restore" : "Archive"}
                </button>
                <button
                  type="button"
                  className="underline text-red-700"
                  disabled={remove.isPending}
                  onClick={() => {
                    if (
                      window.confirm(
                        `Delete this ${SUB_DOCUMENT_KIND_LABELS[d.kind]} from ${d.vendor}?`,
                      )
                    )
                      remove.mutate(d.id);
                  }}
                >
                  Delete
                </button>
              </span>
            )}
          </td>
        </tr>
      </Fragment>
    );

  const table = (rows: SubDocumentDto[]) => (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr>
            <th className="th">Subcontractor</th>
            <th className="th">Status</th>
            <th className="th" />
          </tr>
        </thead>
        <tbody>{rows.map(row)}</tbody>
      </table>
    </div>
  );

  return (
    <section className="card space-y-3" aria-labelledby="sub-documents-heading">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="sub-documents-heading" className="font-semibold">
          W-9s and licenses
        </h2>
        {canEdit && (
          <button type="button" className="text-sm underline" onClick={() => setAdding(!adding)}>
            {adding ? "Close" : "Add a W-9 or license"}
          </button>
        )}
      </div>
      <p className="text-sm text-slate-600">
        Get a W-9 from each sub before the first payment: its tax ID goes on their 1099-NEC, and
        paying without one can leave you owing backup withholding. PayApps keeps the date you got
        it, never the tax ID. A license is checked only when you type its expiry date: which trades
        need one depends on your state.
      </p>
      {list.isLoading && <p>Loading…</p>}
      <ErrorText error={list.error ?? update.error ?? remove.error} />
      {canEdit && adding && (
        <div className="rounded border border-slate-200 p-3">
          <SubDocumentFormView
            key={formKey}
            initial={EMPTY}
            submitLabel={create.isPending ? "Adding…" : "Add"}
            pending={create.isPending}
            vendors={vendors}
            subcontractVendors={subcontractVendors}
            onSubmit={(f) => create.mutate(f)}
          />
          <ErrorText error={create.error} />
        </div>
      )}
      {chase.length > 0 && (
        <div className="space-y-1 rounded border border-amber-300 p-3">
          <h3 className="text-sm font-semibold">To collect ({chase.length})</h3>
          <ul className="divide-y divide-slate-200 text-sm">
            {chase.map((v) => {
              const mine = gaps.filter((g) => g.vendor === v);
              return (
                <li key={v} className="space-y-1 py-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-medium">{v}</span>
                    <a
                      className="underline"
                      href={documentRequestMailto(v, gaps, items, company, certificateEmails)}
                    >
                      Email a request
                    </a>
                  </div>
                  <ul className="pl-4 text-slate-700">
                    {mine.map((g) => (
                      <li key={`${g.kind}-${g.documentId ?? "w9"}`}>{g.message}</li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {list.data && items.length === 0 && (
        <p className="rounded border border-dashed border-slate-300 p-3 text-sm text-slate-600">
          No W-9s or licenses yet.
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
  );
}
