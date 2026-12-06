// The suspect and counterfeit parts register on the Suppliers tab (AS9100D 8.1.4, FAR 52.246-26): each
// suspect item's quarantine, notice, GIDEP report and disposition, with the 60-day report-by date and
// the first thing still to do worked out on the server (@shared/suspect-parts). Recording needs the
// Level 2 + Quality plan; reading works on every plan; only admins delete.
import {
  AUTHENTIC,
  AUTHENTIC_LABEL,
  type Authentic,
  HOW_FOUND,
  HOW_FOUND_LABEL,
  type HowFound,
  SUSPECT_DISPOSITION_LABEL,
  SUSPECT_DISPOSITIONS,
  SUSPECT_PROBLEMS,
  type SuspectCheck,
  type SuspectDisposition,
  type SuspectSummary,
} from "@shared/suspect-parts";
import { RELATED_FOLLOW_UP, relatedLine, type SuspectRelated } from "@shared/suspect-related";
import type { SuspectReminderSettings } from "@shared/suspect-reminders";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../lib/api";
import type { OrgInfo } from "../lib/types";
import { btnCls, btnGhostCls, Card, ErrorText, Field, inputCls } from "../ui";
import { SuspectImport } from "./SuspectImport";

export interface SuspectItem {
  id: string;
  ref: string;
  awareOn: string;
  item: string;
  supplier: string;
  poRef: string;
  lot: string;
  quantity: string;
  electronic: boolean;
  howFound: HowFound;
  why: string;
  quarantine: string;
  notifiedOn: string | null;
  gidepOn: string | null;
  noGidepReason: string;
  instructions: string;
  authentic: Authentic;
  disposition: SuspectDisposition | null;
  closedOn: string | null;
  notes: string;
  reportBy: string;
  check: SuspectCheck;
  checkText: string;
  /** Receipts and NCRs from the same PO or lot; absent from an older server. */
  related?: SuspectRelated;
}

export interface SuspectResponse {
  today: string;
  nextRef: string;
  summary: SuspectSummary;
  items: SuspectItem[];
}

const EMPTY = {
  ref: "",
  awareOn: "",
  item: "",
  supplier: "",
  poRef: "",
  lot: "",
  quantity: "",
  electronic: false,
  howFound: "receiving" as HowFound,
  why: "",
  quarantine: "",
  notifiedOn: "",
  gidepOn: "",
  noGidepReason: "",
  instructions: "",
  authentic: "pending" as Authentic,
  disposition: "" as SuspectDisposition | "",
  closedOn: "",
  notes: "",
};
type Form = typeof EMPTY;

const checkCls = (c: SuspectCheck) =>
  SUSPECT_PROBLEMS.includes(c)
    ? "text-red-800"
    : c === "closed"
      ? "text-stone-500"
      : "text-stone-700";

export function SuspectPartsCard({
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
    queryKey: ["suspect-parts", orgId],
    queryFn: () => api<SuspectResponse>(`/api/orgs/${orgId}/suspect-parts`),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["suspect-parts", orgId] });
  const [form, setForm] = useState<Form>(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [importing, setImporting] = useState(false);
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
    awareOn: form.awareOn || data?.today || "",
    notifiedOn: orNull(form.notifiedOn),
    gidepOn: orNull(form.gidepOn),
    closedOn: orNull(form.closedOn),
    disposition: form.disposition || null,
  });
  const save = useMutation({
    mutationFn: () =>
      editing
        ? api(`/api/orgs/${orgId}/suspect-parts/${editing}`, { method: "PATCH", json: payload() })
        : api(`/api/orgs/${orgId}/suspect-parts`, { method: "POST", json: payload() }),
    onSuccess: () => {
      reset();
      refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/api/orgs/${orgId}/suspect-parts/${id}`, { method: "DELETE" }),
    onSuccess: refresh,
  });
  const startEdit = (r: SuspectItem) => {
    setEditing(r.id);
    setOpen(true);
    setForm({
      ref: r.ref,
      awareOn: r.awareOn,
      item: r.item,
      supplier: r.supplier,
      poRef: r.poRef,
      lot: r.lot,
      quantity: r.quantity,
      electronic: r.electronic,
      howFound: r.howFound,
      why: r.why,
      quarantine: r.quarantine,
      notifiedOn: r.notifiedOn ?? "",
      gidepOn: r.gidepOn ?? "",
      noGidepReason: r.noGidepReason,
      instructions: r.instructions,
      authentic: r.authentic,
      disposition: r.disposition ?? "",
      closedOn: r.closedOn ?? "",
      notes: r.notes,
    });
  };
  const blocked = !info.plan.quality;
  const s = data?.summary;
  const date = (
    k: "awareOn" | "notifiedOn" | "gidepOn" | "closedOn",
    label: string,
    hint?: string,
  ) => (
    <Field label={label} hint={hint}>
      <input
        type="date"
        className={inputCls}
        max={data?.today}
        value={k === "awareOn" ? form.awareOn || data?.today || "" : form[k]}
        required={k === "awareOn"}
        onChange={(e) => set(k, e.target.value)}
      />
    </Field>
  );
  const textField = (
    k: "item" | "supplier" | "poRef" | "lot" | "quantity" | "quarantine" | "instructions",
    label: string,
    placeholder?: string,
    hint?: string,
  ) => (
    <Field label={label} hint={hint}>
      <input
        className={inputCls}
        value={form[k]}
        placeholder={placeholder}
        required={k === "item"}
        onChange={(e) => set(k, e.target.value)}
      />
    </Field>
  );
  return (
    <Card
      title="Suspect and counterfeit parts"
      actions={
        <div className="flex flex-wrap gap-2">
          {canEdit && data && !importing && (
            <button type="button" className={btnGhostCls} onClick={() => setImporting(true)}>
              Import a register
            </button>
          )}
          {data && data.items.length > 0 ? (
            <a className={btnGhostCls} href={`/api/orgs/${orgId}/suspect-parts/export.csv`}>
              Download CSV
            </a>
          ) : null}
        </div>
      }
    >
      <ErrorText error={list.error} />
      {importing && data && (
        <div className="mb-3">
          <SuspectImport
            orgId={orgId}
            today={data.today}
            canAdd={info.plan.quality}
            onUpgrade={isAdmin ? onUpgrade : undefined}
            onImported={refresh}
            onClose={() => setImporting(false)}
          />
        </div>
      )}
      <p className="mb-3 text-sm text-stone-700">
        Each item you have reason to suspect is counterfeit, from the day you became aware of it:
        where it is quarantined, when you sent written notice and the GIDEP report (FAR 52.246-26
        gives 60 days for each, where that clause is in your contract or flowed down to you), and
        what was done with it. The register says the first thing still to do. It is the record
        behind the AS9100D 8.1.4 row on the ISO 9001 tab. The app does not report to GIDEP or decide
        whether a part is counterfeit. General information, not legal advice.
      </p>
      <div className="mb-3">
        <SuspectReminderSetting orgId={orgId} />
      </div>
      {s && s.total > 0 && (
        <p className="mb-3 text-sm" data-testid="suspect-summary">
          {s.open} open of {s.total}.{" "}
          {s.problems > 0 ? (
            <span className="text-red-800">{s.problems} need action.</span>
          ) : (
            "None need action."
          )}
          {s.dueSoon > 0 && (
            <span className="text-amber-900"> {s.dueSoon} due to report in the next 14 days.</span>
          )}
        </p>
      )}
      {data && data.items.length === 0 && (
        <p className="mb-3 text-sm text-stone-600">No suspect items recorded.</p>
      )}
      {data && data.items.length > 0 && (
        <div className="mb-4 overflow-x-auto">
          <table className="w-full text-left text-sm" data-testid="suspect-parts">
            <thead className="text-xs uppercase text-stone-500">
              <tr>
                <th className="py-1 pr-2">No. and date aware</th>
                <th className="pr-2">Item and supplier</th>
                <th className="pr-2">Report by</th>
                <th className="pr-2">Check</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {data.items.map((r) => (
                <tr key={r.id} className="align-top">
                  <td className="py-1.5 pr-2 whitespace-nowrap">
                    {r.ref}
                    <span className="block text-xs text-stone-500">{r.awareOn}</span>
                  </td>
                  <td className="pr-2">
                    {r.item}
                    {r.electronic && <span className="text-xs text-stone-500"> (electronic)</span>}
                    {(r.supplier || r.poRef) && (
                      <span className="block text-xs text-stone-500">
                        {[r.supplier, r.poRef].filter(Boolean).join(", ")}
                      </span>
                    )}
                    {r.related && relatedLine(r.related) && <SameLot related={r.related} />}
                  </td>
                  <td className="pr-2 text-xs whitespace-nowrap">{r.reportBy}</td>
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
        </div>
      )}
      {canEdit && data && !open && (
        <button type="button" className={btnGhostCls} onClick={() => setOpen(true)}>
          Record a suspect item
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
            {editing ? `Edit ${form.ref}` : "Record a suspect item"}
          </p>
          <Field label="Report no." hint={editing ? undefined : `Left blank: ${data.nextRef}.`}>
            <input
              className={inputCls}
              value={form.ref}
              placeholder={data.nextRef}
              onChange={(e) => set("ref", e.target.value)}
            />
          </Field>
          {date(
            "awareOn",
            "Date aware",
            "The day you became aware of it or had reason to suspect it.",
          )}
          {textField("item", "Item", "17-4 PH bar 1 in, or part number")}
          {textField("supplier", "Supplier", "Who sold it to you")}
          {textField("poRef", "PO")}
          {textField("lot", "Lot / heat / date code", "As marked, and as on the cert")}
          {textField("quantity", "Quantity held", "12 pcs, 40 ft")}
          <Field label="How found">
            <select
              className={inputCls}
              value={form.howFound}
              onChange={(e) => set("howFound", e.target.value as HowFound)}
            >
              {HOW_FOUND.map((h) => (
                <option key={h} value={h}>
                  {HOW_FOUND_LABEL[h]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Why suspect">
            <textarea
              className={inputCls}
              rows={2}
              required
              value={form.why}
              placeholder="Heat number on the bar does not match the mill cert"
              onChange={(e) => set("why", e.target.value)}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.electronic}
              onChange={(e) => set("electronic", e.target.checked)}
            />
            Electronic part (the DFARS 252.246-7007 and -7008 clauses may apply too)
          </label>
          {textField(
            "quarantine",
            "Quarantined where",
            "MRB cage, red tag",
            "Blank means not quarantined.",
          )}
          {date("notifiedOn", "Customer or CO notified on")}
          {date("gidepOn", "GIDEP report on")}
          <Field
            label="No GIDEP report because"
            hint="Instead of a GIDEP date, when the report is not yours to make."
          >
            <input
              className={inputCls}
              value={form.noGidepReason}
              placeholder="Our customer reports under the subcontract"
              onChange={(e) => set("noGidepReason", e.target.value)}
            />
          </Field>
          {textField("instructions", "Disposition instructions from", "Who told you, and when")}
          <Field label="Shown authentic?">
            <select
              className={inputCls}
              value={form.authentic}
              onChange={(e) => set("authentic", e.target.value as Authentic)}
            >
              {AUTHENTIC.map((a) => (
                <option key={a} value={a}>
                  {AUTHENTIC_LABEL[a]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Disposition">
            <select
              className={inputCls}
              value={form.disposition}
              onChange={(e) => set("disposition", e.target.value as SuspectDisposition | "")}
            >
              <option value="">Not yet</option>
              {SUSPECT_DISPOSITIONS.map((d) => (
                <option key={d} value={d}>
                  {SUSPECT_DISPOSITION_LABEL[d]}
                </option>
              ))}
            </select>
          </Field>
          {date("closedOn", "Closed on")}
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
              {editing ? "Save changes" : "Record item"}
            </button>
            <button type="button" className={btnGhostCls} onClick={reset}>
              Cancel
            </button>
            {blocked && (
              <span className="text-xs text-stone-700">
                Recording suspect items is part of the Level 2 + Quality plan.{" "}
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

/** The member's own switch for the report-date email 14 and 3 days before, and once after. */
function SuspectReminderSetting({ orgId }: { orgId: string }) {
  const qc = useQueryClient();
  const key = ["suspect-reminders", orgId];
  const url = `/api/orgs/${orgId}/suspect-parts/reminders`;
  const settings = useQuery({ queryKey: key, queryFn: () => api<SuspectReminderSettings>(url) });
  const save = useMutation({
    mutationFn: (on: boolean) => api<SuspectReminderSettings>(url, { method: "PUT", json: { on } }),
    onSuccess: (data) => qc.setQueryData(key, data),
  });
  const s = settings.data;
  if (!s) return <ErrorText error={settings.error} />;
  if (!s.eligible) {
    return (
      <p className="text-sm text-stone-600">
        Admins and owners get an email 14 and 3 days before an open item's report date, and once if
        it passes with the notice or GIDEP report not recorded.
      </p>
    );
  }
  return (
    <div className="space-y-1 text-sm text-stone-700">
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={s.on}
          disabled={save.isPending}
          onChange={(e) => save.mutate(e.target.checked)}
          data-testid="suspect-reminders"
        />
        Email me 14 and 3 days before an open item's report date, and once if it passes
      </label>
      {!s.delivers && (
        <p className="text-xs text-stone-500">
          This deployment is not sending email yet, so nothing goes out until it is set up.
        </p>
      )}
      <ErrorText error={save.error} />
    </div>
  );
}

/** The receipts and NCRs from the suspect item's PO or lot, each with the first thing to look at. */
function SameLot({ related }: { related: SuspectRelated }) {
  return (
    <details className="mt-1 text-xs" data-testid="suspect-related">
      <summary
        className={`cursor-pointer ${related.followUps ? "text-amber-800" : "text-stone-600"}`}
      >
        Same PO or lot: {relatedLine(related)}
      </summary>
      <ul className="mt-1 list-disc pl-4 text-stone-600">
        {related.receipts.map((x) => (
          <li key={x.id}>
            Received {x.receivedOn}
            {x.item && `, ${x.item}`}: {x.quantity} pieces, {x.rejectedQty} rejected
            {x.ncrRef && `, ${x.ncrRef}`}
            {x.followUp && (
              <span className="text-amber-800"> ({RELATED_FOLLOW_UP[x.followUp]})</span>
            )}
          </li>
        ))}
        {related.ncrs.map((n) => (
          <li key={n.id}>
            {n.ref}, found {n.foundOn}
            {n.partNumber && `, ${n.partNumber}`}:{" "}
            {n.via === "receipt" ? "named on a receipt from this PO" : "mentions this lot"}
            {n.open ? (
              <span className="text-amber-800"> ({RELATED_FOLLOW_UP.ncrOpen})</span>
            ) : (
              ", closed"
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}
