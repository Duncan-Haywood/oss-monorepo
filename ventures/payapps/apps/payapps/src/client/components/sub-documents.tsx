// Subcontractors' W-9s and licenses, the second section of the subs' insurance page: the papers
// other than insurance a contractor collects from its own lower-tier subs (src/shared/sub-documents.ts
// has the rules), listed with today's status, and the open-job subs with no W-9 on file or a license
// on file expired or expiring. Editors add, change, archive and delete; every member reads. A request
// email per sub opens in the user's own email program. PayApps never stores a W-9's TIN in the
// record; each record keeps its files (the license card, and the signed W-9 only after an editor
// ticks that PayApps may keep it, since the form shows the sub's TIN).

import type { SubDocumentDto, SubDocumentListDto } from "@shared/api/types";
import { COMPANY_DOCUMENT_EXPIRING_DAYS } from "@shared/company-documents";
import { dayWord } from "@shared/day-word";
import { vendorKey } from "@shared/sub-certificates";
import {
  SUB_DOCUMENT_KIND_LABELS,
  SUB_DOCUMENT_KINDS,
  SUB_W9_FILE_CONSENT_FIELD,
  type SubDocumentGap,
  type SubDocumentKind,
  subDocumentName,
  subDocumentRequestEmail,
} from "@shared/sub-documents";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useState } from "react";
import { api, orgPath } from "../lib/api";
import { AttachmentsPanel } from "./attachments";
import { ErrorText } from "./error";
import { KnownVendorHint } from "./known-vendor";

export interface SubDocumentForm {
  vendor: string;
  email: string;
  kind: SubDocumentKind;
  label: string;
  jurisdiction: string;
  number: string;
  effectiveOn: string;
  expiresOn: string;
  notes: string;
}

export const EMPTY_SUB_DOCUMENT: SubDocumentForm = {
  vendor: "",
  email: "",
  kind: "w9",
  label: "",
  jurisdiction: "",
  number: "",
  effectiveOn: "",
  expiresOn: "",
  notes: "",
};

export const subDocumentBody = (f: SubDocumentForm) => ({
  vendor: f.vendor.trim(),
  email: f.email.trim() || null,
  kind: f.kind,
  label: f.label.trim() || null,
  jurisdiction: f.kind === "w9" ? null : f.jurisdiction.trim() || null,
  // A W-9's number is the sub's TIN: never sent.
  number: f.kind === "w9" ? null : f.number.trim() || null,
  effectiveOn: f.effectiveOn || null,
  expiresOn: f.kind === "w9" ? null : f.expiresOn || null,
  notes: f.notes.trim() || null,
});

const fromDto = (d: SubDocumentDto): SubDocumentForm => ({
  vendor: d.vendor,
  email: d.email ?? "",
  kind: d.kind,
  label: d.label ?? "",
  jurisdiction: d.jurisdiction ?? "",
  number: d.number ?? "",
  effectiveOn: d.effectiveOn ?? "",
  expiresOn: d.expiresOn ?? "",
  notes: d.notes ?? "",
});

export const subDocumentsQuery = (orgId: string) => ({
  queryKey: ["sub-documents", orgId],
  queryFn: () => api<SubDocumentListDto>(orgPath(orgId, "/sub-documents")),
});

function statusText(d: Pick<SubDocumentDto, "status" | "daysLeft">): string {
  if (d.status === "no_expiry") return "No expiry";
  const days = d.daysLeft ?? 0;
  if (d.status === "expired") return days === 0 ? "Expires today" : `Expired ${dayWord(-days)} ago`;
  if (d.status === "expiring") return `Expires in ${days} day${days === 1 ? "" : "s"}`;
  return "Current";
}

const STATUS_CLASS: Record<SubDocumentDto["status"], string> = {
  expired: "bg-red-100 text-red-800",
  expiring: "bg-amber-100 text-amber-800",
  current: "bg-green-100 text-green-800",
  no_expiry: "bg-slate-100 text-slate-700",
};

const GAP_LABEL: Record<SubDocumentGap["problem"], string> = {
  missing: "Missing",
  expired: "Expired",
  expiring: "Expiring",
};

export function SubDocumentFormFields({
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
    key: "vendor" | "email" | "label" | "jurisdiction" | "number" | "notes",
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
  const date = (key: "effectiveOn" | "expiresOn", label: string) => (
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
            PayApps records that you have the sub's signed W-9, not the taxpayer identification
            number on it: keep the form itself in your accounting system or files. Ask for a new one
            when the sub's name, business type or TIN changes, and archive this one.
          </p>
          {date("effectiveOn", "Signed on (optional)")}
        </>
      ) : (
        <>
          {text("label", f.kind === "other" ? "What it is" : "Class or trade (optional)", {
            placeholder: f.kind === "contractor_license" ? "C-10 Electrical" : "",
          })}
          {text("jurisdiction", "State, county or city (optional)", { placeholder: "CA" })}
          {text("number", "License number (optional)")}
          {date("effectiveOn", "Issued or renewed on (optional)")}
          {date("expiresOn", "Expires on (blank if it does not)")}
        </>
      )}
      {text("email", "Email to ask for it (optional)", { type: "email" })}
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

/** A mailto link asking one sub for its W-9 and the licenses that lapsed. */
export function subDocumentMailto(
  vendor: string,
  gaps: SubDocumentGap[],
  items: SubDocumentDto[],
  company: string,
): string {
  const key = vendorKey(vendor);
  const mine = gaps.filter((g) => vendorKey(g.vendor) === key);
  const email = items.find((d) => vendorKey(d.vendor) === key && d.email)?.email ?? "";
  const { subject, body } = subDocumentRequestEmail({ company, vendor, gaps: mine });
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** The W-9s and licenses section: the list, the subs to chase and (for editors) the add form. */
export function SubDocumentsSection({
  orgId,
  canEdit,
  company,
  extraVendors = [],
}: {
  orgId: string;
  canEdit: boolean;
  company: string;
  /** Names already typed on the insurance list, for the form's suggestions. */
  extraVendors?: string[];
}) {
  const qc = useQueryClient();
  const list = useQuery(subDocumentsQuery(orgId));
  const refresh = () => qc.invalidateQueries({ queryKey: ["sub-documents", orgId] });
  const [editing, setEditing] = useState<string | null>(null);
  const [filesOpen, setFilesOpen] = useState<string | null>(null);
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
    ...new Set([...subcontractVendors, ...extraVendors, ...items.map((d) => d.vendor)]),
  ].sort((a, b) => a.localeCompare(b));
  const active = items.filter((d) => !d.archived);
  const archived = items.filter((d) => d.archived);
  const chase: string[] = [];
  const seen = new Set<string>();
  for (const g of gaps) {
    const k = vendorKey(g.vendor);
    if (!seen.has(k)) {
      seen.add(k);
      chase.push(g.vendor);
    }
  }

  const row = (d: SubDocumentDto) =>
    editing === d.id ? (
      <tr key={d.id}>
        <td className="td" colSpan={3}>
          <SubDocumentFormFields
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
            <div className="text-xs text-slate-500">
              {subDocumentName(d)}
              {d.number ? ` · ${d.number}` : ""}
              {d.kind === "w9" && d.effectiveOn ? ` · signed ${d.effectiveOn}` : ""}
            </div>
            {d.notes && <div className="text-xs text-slate-500">{d.notes}</div>}
          </td>
          <td className="td whitespace-nowrap">
            <div>{d.expiresOn ?? "—"}</div>
            {d.archived ? (
              <span className="text-xs">Archived</span>
            ) : (
              <span className={`rounded px-2 py-0.5 text-xs ${STATUS_CLASS[d.status]}`}>
                {statusText(d)}
              </span>
            )}
          </td>
          <td className="td whitespace-nowrap text-right">
            <span className="flex justify-end gap-2 text-sm">
              <button
                type="button"
                className="underline"
                aria-expanded={filesOpen === d.id}
                onClick={() => setFilesOpen(filesOpen === d.id ? null : d.id)}
              >
                {d.files.length
                  ? `Files (${d.files.length})`
                  : canEdit
                    ? "Add the file"
                    : "No files"}
              </button>
              {canEdit && (
                <>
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
                      if (window.confirm(`Delete this ${subDocumentName(d)} from ${d.vendor}?`))
                        remove.mutate(d.id);
                    }}
                  >
                    Delete
                  </button>
                </>
              )}
            </span>
          </td>
        </tr>
        {filesOpen === d.id && (
          <tr>
            <td className="td" colSpan={3}>
              <SubDocumentFiles orgId={orgId} doc={d} canEdit={canEdit} onChanged={refresh} />
            </td>
          </tr>
        )}
      </Fragment>
    );

  const table = (rows: SubDocumentDto[]) => (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr>
            <th className="th">Subcontractor</th>
            <th className="th">Expires</th>
            <th className="th" />
          </tr>
        </thead>
        <tbody>{rows.map(row)}</tbody>
      </table>
    </div>
  );

  return (
    <section id="sub-documents" className="card space-y-3">
      <h2 className="text-lg font-semibold">W-9s and licenses</h2>
      <p className="text-sm text-slate-600">
        A signed W-9 from each sub before you pay them: it gives you the taxpayer identification
        number for their 1099-NEC, and without one you may have to backup withhold. And their
        contractor's license, if their trade needs one where they work: PayApps flags a license{" "}
        {COMPANY_DOCUMENT_EXPIRING_DAYS} days before the expiry date you type. It reads only what
        you type: it does not check a license with the state board or a TIN with the IRS, and it
        never stores the TIN. This is not tax or legal advice.
      </p>
      {list.isLoading && <p>Loading…</p>}
      <ErrorText error={list.error ?? update.error ?? remove.error} />
      {list.data && items.length === 0 && (
        <p className="rounded border border-dashed border-slate-300 p-3 text-sm text-slate-600">
          No W-9s or licenses yet. Record the W-9 of each sub working on an open job, and any
          contractor's license with its expiry date.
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
      {chase.length > 0 && (
        <div className="space-y-2 rounded border border-amber-300 p-3">
          <h3 className="font-semibold">W-9s and licenses to chase ({chase.length})</h3>
          <ul className="divide-y divide-slate-200 text-sm">
            {chase.map((v) => {
              const mine = gaps.filter((g) => vendorKey(g.vendor) === vendorKey(v));
              return (
                <li key={v} className="space-y-1 py-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-medium">{v}</span>
                    <a className="underline" href={subDocumentMailto(v, gaps, items, company)}>
                      Email a request
                    </a>
                  </div>
                  <ul className="pl-4 text-slate-700">
                    {mine.map((g) => (
                      <li key={`${g.kind}-${g.name}`}>
                        <span
                          className={`mr-2 rounded px-2 py-0.5 text-xs ${g.problem === "expiring" ? STATUS_CLASS.expiring : STATUS_CLASS.expired}`}
                        >
                          {GAP_LABEL[g.problem]}
                        </span>
                        {g.name}
                        {g.expiresOn ? ` (${g.expiresOn})` : ""}, {g.jobs.join(", ")}
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {canEdit && (
        <details className="rounded border border-slate-200 p-3" open={items.length === 0}>
          <summary className="cursor-pointer font-medium">Add a W-9 or license</summary>
          <div className="pt-2">
            <SubDocumentFormFields
              key={formKey}
              initial={EMPTY_SUB_DOCUMENT}
              submitLabel={create.isPending ? "Adding…" : "Add"}
              pending={create.isPending}
              vendors={vendors}
              subcontractVendors={subcontractVendors}
              onSubmit={(f) => create.mutate(f)}
            />
            <ErrorText error={create.error} />
          </div>
        </details>
      )}
    </section>
  );
}

/**
 * The files kept with one sub's record. For a W-9 an editor first ticks that PayApps may keep the
 * signed form, since it shows the sub's taxpayer identification number; the Worker refuses the
 * upload without that answer.
 */
export function SubDocumentFiles({
  orgId,
  doc,
  canEdit,
  onChanged,
}: {
  orgId: string;
  doc: Pick<SubDocumentDto, "id" | "kind" | "files" | "vendor">;
  canEdit: boolean;
  onChanged?: () => unknown;
}) {
  const [keepTaxId, setKeepTaxId] = useState(false);
  const base = orgPath(orgId, `/sub-documents/${encodeURIComponent(doc.id)}`);
  const isW9 = doc.kind === "w9";
  if (isW9 && canEdit && !keepTaxId && doc.files.length === 0) {
    return (
      <div className="max-w-2xl space-y-2 text-sm">
        <p className="text-slate-600">
          A signed W-9 shows {doc.vendor}&apos;s taxpayer identification number (an EIN, or a Social
          Security number for a sole proprietor). PayApps never keeps that number in the record
          above. Keeping the signed form here is your choice: it is stored privately for your
          company like your other files, every member of the company can download it, and it is
          deleted when you delete the file or this record. You can also keep it in your accounting
          system instead.
        </p>
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            checked={keepTaxId}
            onChange={(e) => setKeepTaxId(e.target.checked)}
          />
          <span>Keep the signed W-9 in PayApps, with the number it shows</span>
        </label>
      </div>
    );
  }
  return (
    <AttachmentsPanel
      base={base}
      holder="subDocument"
      embedded
      onChanged={onChanged}
      uploadFields={isW9 ? { [SUB_W9_FILE_CONSENT_FIELD]: "yes" } : undefined}
    />
  );
}
