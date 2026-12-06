// The FOD log on the NCRs tab (foreign object prevention, AS9100D's addition inside ISO 9001 8.5.4):
// each walk, close-out inspection and tool count, and each lost tool or foreign object, with the first
// thing still to do worked out on the server (@shared/fod-log) and when each area was last checked.
// Recording needs the Level 2 + Quality plan; reading works on every plan; only admins delete.
import {
  FOD_KIND_LABEL,
  FOD_KINDS,
  FOD_PROBLEMS,
  FOD_RESULT_LABEL,
  FOD_RESULTS,
  FOD_STALE_DAYS,
  type FodCheck,
  type FodKind,
  type FodResult,
  type FodSummary,
} from "@shared/fod-log";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../lib/api";
import type { OrgInfo } from "../lib/types";
import { btnCls, btnGhostCls, Card, ErrorText, Field, inputCls } from "../ui";

export interface FodItem {
  id: string;
  ref: string;
  on: string;
  kind: FodKind;
  area: string;
  by: string;
  result: FodResult;
  what: string;
  partRef: string;
  productAffected: boolean;
  action: string;
  ncrRef: string;
  resolvedOn: string | null;
  notes: string;
  check: FodCheck;
  checkText: string;
}

export interface FodResponse {
  today: string;
  nextRef: string;
  summary: FodSummary;
  items: FodItem[];
}

const EMPTY = {
  ref: "",
  on: "",
  kind: "walk" as FodKind,
  area: "",
  by: "",
  result: "clear" as FodResult,
  what: "",
  partRef: "",
  productAffected: false,
  action: "",
  ncrRef: "",
  resolvedOn: "",
  notes: "",
};
type Form = typeof EMPTY;

const checkCls = (c: FodCheck) =>
  FOD_PROBLEMS.includes(c)
    ? "text-red-800"
    : c === "closed" || c === "clear"
      ? "text-stone-500"
      : "text-stone-700";

/** Most recent rows shown before "Show all". */
const SHOWN = 25;

export function FodLogCard({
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
    queryKey: ["fod-log", orgId],
    queryFn: () => api<FodResponse>(`/api/orgs/${orgId}/fod-log`),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["fod-log", orgId] });
  const [form, setForm] = useState<Form>(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const data = list.data;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const reset = () => {
    setForm(EMPTY);
    setEditing(null);
    setOpen(false);
  };
  const payload = () => ({
    ...form,
    ref: form.ref || undefined,
    on: form.on || data?.today || "",
    resolvedOn: form.resolvedOn ? form.resolvedOn : null,
    productAffected: form.result !== "clear" && form.productAffected,
  });
  const save = useMutation({
    mutationFn: () =>
      editing
        ? api(`/api/orgs/${orgId}/fod-log/${editing}`, { method: "PATCH", json: payload() })
        : api(`/api/orgs/${orgId}/fod-log`, { method: "POST", json: payload() }),
    onSuccess: () => {
      reset();
      refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/api/orgs/${orgId}/fod-log/${id}`, { method: "DELETE" }),
    onSuccess: refresh,
  });
  const startEdit = (r: FodItem) => {
    setEditing(r.id);
    setOpen(true);
    setForm({
      ref: r.ref,
      on: r.on,
      kind: r.kind,
      area: r.area,
      by: r.by,
      result: r.result,
      what: r.what,
      partRef: r.partRef,
      productAffected: r.productAffected,
      action: r.action,
      ncrRef: r.ncrRef,
      resolvedOn: r.resolvedOn ?? "",
      notes: r.notes,
    });
  };
  // A new area check starts from an area already in the log.
  const checkArea = (area: string) => {
    setEditing(null);
    setForm({ ...EMPTY, area });
    setOpen(true);
  };
  const blocked = !info.plan.quality;
  const s = data?.summary;
  const stale = s?.areas.filter((a) => a.stale) ?? [];
  const shown = data ? (all ? data.items : data.items.slice(0, SHOWN)) : [];
  const finding = form.result !== "clear";
  const textField = (
    k: "area" | "by" | "partRef" | "ncrRef",
    label: string,
    placeholder?: string,
    hint?: string,
  ) => (
    <Field label={label} hint={hint}>
      <input
        className={inputCls}
        value={form[k]}
        placeholder={placeholder}
        required={k === "area"}
        list={k === "area" ? "fod-areas" : undefined}
        onChange={(e) => set(k, e.target.value)}
      />
    </Field>
  );
  return (
    <Card
      title="FOD log (foreign object prevention)"
      actions={
        data && data.items.length > 0 ? (
          <a className={btnGhostCls} href={`/api/orgs/${orgId}/fod-log/export.csv`}>
            Download CSV
          </a>
        ) : undefined
      }
    >
      <ErrorText error={list.error} />
      <p className="mb-3 text-sm text-stone-700">
        Each FOD walk, close-out inspection and tool count, and each lost tool or foreign object
        found: where, by whom, what was found and what was done. A find that reached a part points
        to its NCR. AS9100D adds foreign object prevention under ISO 9001 8.5.4 (Preservation); read
        the requirement in your own copy of the standard. The log does not decide whether a part is
        damaged.
      </p>
      {s && s.total > 0 && (
        <p className="mb-3 text-sm" data-testid="fod-summary">
          {s.last30} check{s.last30 === 1 ? "" : "s"} in the last 30 days. {s.finds365} find
          {s.finds365 === 1 ? "" : "s"} in the last 12 months
          {s.affected365 > 0 ? `, ${s.affected365} that reached a part` : ""}.{" "}
          {s.problems > 0 ? (
            <span className="text-red-800">{s.problems} need action.</span>
          ) : (
            "None need action."
          )}
        </p>
      )}
      {s && s.areas.length > 0 && (
        <div className="mb-4 overflow-x-auto">
          <table className="w-full text-left text-sm" data-testid="fod-areas">
            <thead className="text-xs uppercase text-stone-500">
              <tr>
                <th className="py-1 pr-2">Area</th>
                <th className="pr-2">Last check</th>
                <th className="pr-2">Checks, finds (12 months)</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {s.areas.map((a) => (
                <tr key={a.area} className="align-top">
                  <td className="py-1.5 pr-2">{a.area}</td>
                  <td className={`pr-2 text-xs ${a.stale ? "text-amber-900" : ""}`}>
                    {a.lastOn} ({a.daysSince === 0 ? "today" : `${a.daysSince} d ago`})
                  </td>
                  <td className="pr-2 text-xs">
                    {a.checks}, {a.finds}
                  </td>
                  <td>
                    {canEdit && (
                      <button
                        type="button"
                        className="text-xs underline"
                        onClick={() => checkArea(a.area)}
                      >
                        Log a check
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {stale.length > 0 && (
            <p className="mt-1 text-xs text-amber-900">
              {stale.length} area{stale.length === 1 ? "" : "s"} not checked in over{" "}
              {FOD_STALE_DAYS} days. {FOD_STALE_DAYS} days is this app's flag, not a figure from the
              standard; set your own interval in your FOD procedure.
            </p>
          )}
        </div>
      )}
      {data && data.items.length === 0 && (
        <p className="mb-3 text-sm text-stone-600">No FOD checks recorded.</p>
      )}
      {data && data.items.length > 0 && (
        <div className="mb-4 overflow-x-auto">
          <table className="w-full text-left text-sm" data-testid="fod-log">
            <thead className="text-xs uppercase text-stone-500">
              <tr>
                <th className="py-1 pr-2">No. and date</th>
                <th className="pr-2">Kind and area</th>
                <th className="pr-2">Result</th>
                <th className="pr-2">Check</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {shown.map((r) => (
                <tr key={r.id} className="align-top">
                  <td className="py-1.5 pr-2 whitespace-nowrap">
                    {r.ref}
                    <span className="block text-xs text-stone-500">{r.on}</span>
                  </td>
                  <td className="pr-2">
                    {FOD_KIND_LABEL[r.kind]}
                    <span className="block text-xs text-stone-500">
                      {[r.area, r.by].filter(Boolean).join(", ")}
                    </span>
                  </td>
                  <td className="pr-2 text-xs">
                    {r.result === "clear" ? "Clear" : r.what}
                    {r.productAffected && (
                      <span className="block text-stone-500">
                        Reached {r.partRef || "a part"}
                        {r.ncrRef ? `, ${r.ncrRef}` : ""}
                      </span>
                    )}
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
          {data.items.length > SHOWN && (
            <button type="button" className="mt-2 text-xs underline" onClick={() => setAll(!all)}>
              {all ? "Show fewer" : `Show all ${data.items.length}`}
            </button>
          )}
        </div>
      )}
      {canEdit && data && !open && (
        <button type="button" className={btnGhostCls} onClick={() => setOpen(true)}>
          Log a FOD check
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
            {editing ? `Edit ${form.ref}` : "Log a FOD check"}
          </p>
          <datalist id="fod-areas">
            {s?.areas.map((a) => (
              <option key={a.area} value={a.area} />
            ))}
          </datalist>
          <Field label="No." hint={editing ? undefined : `Left blank: ${data.nextRef}.`}>
            <input
              className={inputCls}
              value={form.ref}
              placeholder={data.nextRef}
              onChange={(e) => set("ref", e.target.value)}
            />
          </Field>
          <Field label="Date">
            <input
              type="date"
              className={inputCls}
              max={data.today}
              required
              value={form.on || data.today}
              onChange={(e) => set("on", e.target.value)}
            />
          </Field>
          <Field label="Kind">
            <select
              className={inputCls}
              value={form.kind}
              onChange={(e) => {
                const kind = e.target.value as FodKind;
                setForm((f) => ({
                  ...f,
                  kind,
                  // A lost item or a find in a part is never clear.
                  result:
                    f.result === "clear" && kind === "lost_item"
                      ? "missing"
                      : f.result === "clear" && kind === "product_find"
                        ? "found"
                        : f.result,
                }));
              }}
            >
              {FOD_KINDS.map((k) => (
                <option key={k} value={k}>
                  {FOD_KIND_LABEL[k]}
                </option>
              ))}
            </select>
          </Field>
          {textField("area", "Area", "Cell 3, Haas VF-4, assembly bench")}
          {textField("by", "Checked by")}
          <Field label="Result">
            <select
              className={inputCls}
              value={form.result}
              onChange={(e) => set("result", e.target.value as FodResult)}
            >
              {FOD_RESULTS.map((r) => (
                <option key={r} value={r}>
                  {FOD_RESULT_LABEL[r]}
                </option>
              ))}
            </select>
          </Field>
          {finding && (
            <>
              <Field label={form.result === "missing" ? "What is missing" : "What was found"}>
                <textarea
                  className={inputCls}
                  rows={2}
                  required
                  value={form.what}
                  placeholder={
                    form.result === "missing"
                      ? "5/32 hex key from shadow board 2"
                      : "Chips in a bore"
                  }
                  onChange={(e) => set("what", e.target.value)}
                />
              </Field>
              {textField("partRef", "Part or job", "P-1042 rev C, job 2291")}
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.productAffected}
                  onChange={(e) => set("productAffected", e.target.checked)}
                />
                It reached a part (found in it, or could have damaged it)
              </label>
              {form.productAffected &&
                textField("ncrRef", "NCR", "NCR-0042", "The number on the NCR you logged above.")}
              <Field label="Action">
                <textarea
                  className={inputCls}
                  rows={2}
                  value={form.action}
                  placeholder="Removed, bore flushed and re-inspected"
                  onChange={(e) => set("action", e.target.value)}
                />
              </Field>
              <Field
                label="Closed on"
                hint={form.result === "missing" ? "The day the item was found." : undefined}
              >
                <input
                  type="date"
                  className={inputCls}
                  max={data.today}
                  value={form.resolvedOn}
                  onChange={(e) => set("resolvedOn", e.target.value)}
                />
              </Field>
            </>
          )}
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
              {editing ? "Save changes" : "Log check"}
            </button>
            <button type="button" className={btnGhostCls} onClick={reset}>
              Cancel
            </button>
            {blocked && (
              <span className="text-xs text-stone-700">
                Logging FOD checks is part of the Level 2 + Quality plan.{" "}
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
