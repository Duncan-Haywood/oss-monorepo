// The first article inspection log on the ISO 9001 tab (AS9100D 8.5.1.3): each first article by part
// number and revision, why it was run, full or partial, the result and the customer's answer, with one
// line per revision saying whether it has a current first article, worked out on the server
// (@shared/first-articles). Recording needs the Level 2 + Quality plan; reading works on every plan;
// only admins delete.
import {
  FAI_APPROVAL_LABEL,
  FAI_APPROVALS,
  FAI_CHECK,
  FAI_KIND_LABEL,
  FAI_KINDS,
  FAI_PROBLEMS,
  FAI_REASON_LABEL,
  FAI_REASONS,
  FAI_RESULT_LABEL,
  FAI_RESULTS,
  type FaiApproval,
  type FaiCheck,
  type FaiKind,
  type FaiPart,
  type FaiReason,
  type FaiResult,
  type FaiSummary,
} from "@shared/first-articles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../lib/api";
import type { OrgInfo } from "../lib/types";
import { btnCls, btnGhostCls, Card, ErrorText, Field, inputCls } from "../ui";

export interface FaiItem {
  id: string;
  ref: string;
  partNumber: string;
  partName: string;
  revision: string;
  serial: string;
  customer: string;
  jobRef: string;
  kind: FaiKind;
  reason: FaiReason;
  basedOn: string;
  startedOn: string;
  completedOn: string | null;
  characteristics: number | null;
  rejectedCount: number;
  result: FaiResult;
  ncrRef: string;
  approval: FaiApproval;
  approvedOn: string | null;
  inspector: string;
  notes: string;
  check: FaiCheck;
  checkText: string;
}

export interface FaiResponse {
  today: string;
  nextRef: string;
  summary: FaiSummary;
  parts: FaiPart[];
  items: FaiItem[];
}

const EMPTY = {
  ref: "",
  partNumber: "",
  partName: "",
  revision: "",
  serial: "",
  customer: "",
  jobRef: "",
  kind: "full" as FaiKind,
  reason: "new_part" as FaiReason,
  basedOn: "",
  startedOn: "",
  completedOn: "",
  characteristics: "",
  rejectedCount: "",
  result: "open" as FaiResult,
  ncrRef: "",
  approval: "not_required" as FaiApproval,
  approvedOn: "",
  inspector: "",
  notes: "",
};
type Form = typeof EMPTY;

const checkCls = (c: FaiCheck) =>
  FAI_PROBLEMS.includes(c)
    ? "text-red-800"
    : c === "superseded"
      ? "text-stone-500"
      : c === "current"
        ? "text-emerald-800"
        : "text-stone-700";

export function FirstArticlesCard({
  orgId,
  info,
  onUpgrade,
}: {
  orgId: string;
  info: OrgInfo;
  onUpgrade: () => void;
}) {
  const qc = useQueryClient();
  const canEdit = info.role !== "viewer";
  const isAdmin = info.role === "owner" || info.role === "admin";
  const list = useQuery({
    queryKey: ["first-articles", orgId],
    queryFn: () => api<FaiResponse>(`/api/orgs/${orgId}/first-articles`),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["first-articles", orgId] });
  const [form, setForm] = useState<Form>(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const data = list.data;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const reset = () => {
    setForm(EMPTY);
    setEditing(null);
    setOpen(false);
  };
  const orNull = (s: string) => (s ? s : null);
  const payload = () => ({
    ...form,
    ref: form.ref || undefined,
    startedOn: form.startedOn || data?.today || "",
    completedOn: orNull(form.completedOn),
    approvedOn: orNull(form.approvedOn),
    characteristics: form.characteristics === "" ? null : Number(form.characteristics),
    rejectedCount: form.rejectedCount === "" ? 0 : Number(form.rejectedCount),
  });
  const save = useMutation({
    mutationFn: () =>
      editing
        ? api(`/api/orgs/${orgId}/first-articles/${editing}`, { method: "PATCH", json: payload() })
        : api(`/api/orgs/${orgId}/first-articles`, { method: "POST", json: payload() }),
    onSuccess: () => {
      reset();
      refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) =>
      api(`/api/orgs/${orgId}/first-articles/${id}`, { method: "DELETE" }),
    onSuccess: refresh,
  });
  const startEdit = (r: FaiItem) => {
    setEditing(r.id);
    setOpen(true);
    setForm({
      ref: r.ref,
      partNumber: r.partNumber,
      partName: r.partName,
      revision: r.revision,
      serial: r.serial,
      customer: r.customer,
      jobRef: r.jobRef,
      kind: r.kind,
      reason: r.reason,
      basedOn: r.basedOn,
      startedOn: r.startedOn,
      completedOn: r.completedOn ?? "",
      characteristics: r.characteristics === null ? "" : String(r.characteristics),
      rejectedCount: r.rejectedCount ? String(r.rejectedCount) : "",
      result: r.result,
      ncrRef: r.ncrRef,
      approval: r.approval,
      approvedOn: r.approvedOn ?? "",
      inspector: r.inspector,
      notes: r.notes,
    });
  };
  const blocked = !info.plan.quality;
  const s = data?.summary;
  const items = (data?.items ?? []).filter((r) => showAll || r.check !== "superseded");
  const hidden = (data?.items.length ?? 0) - items.length;
  const date = (k: "startedOn" | "completedOn" | "approvedOn", label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      <input
        type="date"
        className={inputCls}
        max={data?.today}
        value={k === "startedOn" ? form.startedOn || data?.today || "" : form[k]}
        required={k === "startedOn"}
        onChange={(e) => set(k, e.target.value)}
      />
    </Field>
  );
  const textField = (
    k:
      | "partNumber"
      | "partName"
      | "revision"
      | "serial"
      | "customer"
      | "jobRef"
      | "basedOn"
      | "ncrRef"
      | "inspector",
    label: string,
    placeholder?: string,
    hint?: string,
  ) => (
    <Field label={label} hint={hint}>
      <input
        className={inputCls}
        value={form[k]}
        placeholder={placeholder}
        required={k === "partNumber" || k === "revision"}
        onChange={(e) => set(k, e.target.value)}
      />
    </Field>
  );
  const count = (k: "characteristics" | "rejectedCount", label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      <input
        type="number"
        min={k === "characteristics" ? 1 : 0}
        step={1}
        inputMode="numeric"
        className={inputCls}
        value={form[k]}
        onChange={(e) => set(k, e.target.value)}
      />
    </Field>
  );
  const select = <K extends "kind" | "reason" | "result" | "approval">(
    k: K,
    label: string,
    values: readonly Form[K][],
    labels: Record<Form[K], string>,
  ) => (
    <Field label={label}>
      <select
        className={inputCls}
        value={form[k]}
        onChange={(e) => set(k, e.target.value as Form[K])}
      >
        {values.map((v) => (
          <option key={v} value={v}>
            {labels[v]}
          </option>
        ))}
      </select>
    </Field>
  );
  return (
    <Card
      title="First article inspections"
      actions={
        data && data.items.length > 0 ? (
          <a className={btnGhostCls} href={`/api/orgs/${orgId}/first-articles/export.csv`}>
            Download CSV
          </a>
        ) : undefined
      }
    >
      <ErrorText error={list.error} />
      <p className="mb-3 text-sm text-stone-700">
        Each first article you ran, by part number and drawing revision: why it was run, full or
        partial, the result, the NCR for a rejected one and the customer's answer. The log says
        which revisions have a current first article and which need a rerun. It is the record behind
        the AS9100D 8.5.1.3 row above; the report itself (AS9102 Forms 1 to 3 or your customer's
        forms) stays where you make it. When a first article is due is set by your customer's PO
        clauses and quality manual: the app shows what the log holds, it does not decide that one is
        or is not required.
      </p>
      {s && s.total > 0 && (
        <p className="mb-3 text-sm" data-testid="fai-summary">
          {s.current} of {s.parts} part revision{s.parts === 1 ? "" : "s"} with a current first
          article.{" "}
          {s.problems > 0 ? (
            <span className="text-red-800">{s.problems} need action.</span>
          ) : (
            "None need action."
          )}
          {s.firstPassPercent !== null && ` First-pass accepted: ${s.firstPassPercent}%.`}
          {s.characteristics > 0 &&
            ` ${s.rejectedCharacteristics} of ${s.characteristics} characteristics rejected.`}
        </p>
      )}
      {data && data.items.length === 0 && (
        <p className="mb-3 text-sm text-stone-600">No first articles recorded.</p>
      )}
      {data && data.parts.length > 0 && (
        <div className="mb-4 overflow-x-auto">
          <p className="mb-1 text-xs font-medium uppercase text-stone-500">By part and revision</p>
          <table className="w-full text-left text-sm" data-testid="fai-parts">
            <thead className="text-xs uppercase text-stone-500">
              <tr>
                <th className="py-1 pr-2">Part</th>
                <th className="pr-2">Rev</th>
                <th className="pr-2">Newest FAI</th>
                <th className="pr-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {data.parts.map((p) => (
                <tr key={`${p.partNumber}|${p.revision}`} className="align-top">
                  <td className="py-1.5 pr-2">
                    {p.partNumber}
                    {p.partName && (
                      <span className="block text-xs text-stone-500">{p.partName}</span>
                    )}
                  </td>
                  <td className="pr-2">{p.revision}</td>
                  <td className="pr-2 text-xs whitespace-nowrap">
                    {p.latestRef} {p.latestOn}
                    {p.count > 1 && <span className="text-stone-500"> ({p.count} logged)</span>}
                  </td>
                  <td className={`pr-2 text-xs ${checkCls(p.check)}`}>{FAI_CHECK[p.check]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && data.items.length > 0 && (
        <div className="mb-4 overflow-x-auto">
          <p className="mb-1 text-xs font-medium uppercase text-stone-500">Log</p>
          <table className="w-full text-left text-sm" data-testid="first-articles">
            <thead className="text-xs uppercase text-stone-500">
              <tr>
                <th className="py-1 pr-2">No. and start</th>
                <th className="pr-2">Part, rev and reason</th>
                <th className="pr-2">Result</th>
                <th className="pr-2">Check</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {items.map((r) => (
                <tr key={r.id} className="align-top">
                  <td className="py-1.5 pr-2 whitespace-nowrap">
                    {r.ref}
                    <span className="block text-xs text-stone-500">{r.startedOn}</span>
                  </td>
                  <td className="pr-2">
                    {r.partNumber} rev {r.revision}
                    <span className="block text-xs text-stone-500">
                      {FAI_KIND_LABEL[r.kind]}, {FAI_REASON_LABEL[r.reason].toLowerCase()}
                      {r.basedOn && `, updates ${r.basedOn}`}
                    </span>
                  </td>
                  <td className="pr-2 text-xs">
                    {FAI_RESULT_LABEL[r.result]}
                    {r.characteristics !== null &&
                      ` (${r.rejectedCount} of ${r.characteristics} rejected)`}
                    {r.ncrRef && <span className="block text-stone-500">{r.ncrRef}</span>}
                  </td>
                  <td className={`pr-2 text-xs ${checkCls(r.check)}`}>{r.checkText}</td>
                  <td className="space-x-2 whitespace-nowrap">
                    {canEdit && (
                      <button
                        type="button"
                        className="text-xs underline"
                        onClick={() => startEdit(r)}
                      >
                        Edit
                      </button>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        className="text-xs text-red-700 underline"
                        onClick={() => {
                          if (window.confirm(`Delete ${r.ref}? The record is gone for good.`))
                            remove.mutate(r.id);
                        }}
                      >
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {(hidden > 0 || showAll) && (
            <button
              type="button"
              className="mt-1 text-xs underline"
              onClick={() => setShowAll((v) => !v)}
            >
              {showAll ? "Hide superseded" : `Show ${hidden} superseded`}
            </button>
          )}
        </div>
      )}
      {canEdit && data && !open && (
        <button type="button" className={btnGhostCls} onClick={() => setOpen(true)}>
          Record a first article
        </button>
      )}
      {canEdit && data && open && (
        <form
          className="grid gap-3 border-t border-stone-200 pt-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <p className="text-sm font-medium sm:col-span-2">
            {editing ? `Edit ${form.ref}` : "Record a first article"}
          </p>
          <Field label="FAI report no." hint={editing ? undefined : `Left blank: ${data.nextRef}.`}>
            <input
              className={inputCls}
              value={form.ref}
              placeholder={data.nextRef}
              onChange={(e) => set("ref", e.target.value)}
            />
          </Field>
          {date("startedOn", "Started on")}
          {textField("partNumber", "Part number", "1042-A")}
          {textField("revision", "Revision", "C", "As printed on the drawing.")}
          {textField("partName", "Part name", "Bracket")}
          {textField("serial", "Serial or lot inspected")}
          {textField("customer", "Customer")}
          {textField("jobRef", "PO or job")}
          {select("kind", "Full or partial", FAI_KINDS, FAI_KIND_LABEL)}
          {select("reason", "Reason", FAI_REASONS, FAI_REASON_LABEL)}
          {textField(
            "basedOn",
            "Updates FAI",
            "FAI-001",
            "For a partial: the full first article it updates.",
          )}
          {textField("inspector", "Inspector")}
          {count("characteristics", "Characteristics", "Balloons on Form 3; blank if not counted.")}
          {count("rejectedCount", "Rejected characteristics")}
          {select("result", "Result", FAI_RESULTS, FAI_RESULT_LABEL)}
          {date("completedOn", "Result recorded on")}
          {textField("ncrRef", "NCR", "NCR-012", "For a rejected first article.")}
          {select("approval", "Customer approval", FAI_APPROVALS, FAI_APPROVAL_LABEL)}
          {date("approvedOn", "Customer answered on")}
          <Field label="Notes">
            <textarea
              className={inputCls}
              rows={2}
              value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
            />
          </Field>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <button type="submit" className={btnCls} disabled={save.isPending || blocked}>
              {editing ? "Save changes" : "Record first article"}
            </button>
            <button type="button" className={btnGhostCls} onClick={reset}>
              Cancel
            </button>
            {blocked && (
              <span className="text-xs text-stone-700">
                Recording first articles is part of the Level 2 + Quality plan.{" "}
                {isAdmin ? (
                  <button type="button" className="underline" onClick={onUpgrade}>
                    See plans
                  </button>
                ) : (
                  "Ask an admin of this organization to upgrade."
                )}
              </span>
            )}
          </div>
          <ErrorText error={save.error} />
        </form>
      )}
    </Card>
  );
}
