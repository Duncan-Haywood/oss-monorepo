// The receiving log on the Suppliers tab: each delivery's promised and received dates and the pieces
// rejected at receiving, and each supplier's on-time and accepted figures over the last year. The
// figures are worked out on the server (@shared/supplier-receipts); this view shows them and edits
// the rows. Recording needs the Level 2 + Quality plan; reading and deleting work on every plan.
import {
  daysLate,
  REVIEW_MONTH_CHOICES,
  type ReviewPolicy,
  reviewFlagText,
  type SupplierPerformance,
  type SupplierReviewStatus,
} from "@shared/supplier-receipts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../lib/api";
import type { OrgInfo } from "../lib/types";
import { btnCls, btnGhostCls, Card, ErrorText, Field, inputCls } from "../ui";
import { ReceiptImport } from "./ReceiptImport";

export interface ReceiptItem {
  id: string;
  supplierId: string;
  supplierName: string;
  poRef: string;
  item: string;
  dueOn: string | null;
  receivedOn: string;
  quantity: number;
  rejectedQty: number;
  ncrRef: string;
  notes: string;
}

export interface ReceiptsResponse {
  today: string;
  window: { from: string; to: string };
  total: number;
  items: ReceiptItem[];
  performance: SupplierPerformance[];
  policy: ReviewPolicy;
  reviews: SupplierReviewStatus[];
}

const EMPTY = {
  supplierId: "",
  poRef: "",
  item: "",
  dueOn: null as string | null,
  receivedOn: "",
  quantity: "",
  rejectedQty: "0",
  ncrRef: "",
  notes: "",
};

const pctText = (v: number | null) => (v === null ? "—" : `${v}%`);
const markText = (v: number | null) => (v === null ? "none" : `${v}%`);
const markInput = (v: string): number | null => (v.trim() === "" ? null : Number(v));

/** The shop's pass marks and review interval: shown to everyone, edited by admins. */
function PassMarks({
  orgId,
  policy,
  isAdmin,
  blocked,
  onSaved,
}: {
  orgId: string;
  policy: ReviewPolicy;
  isAdmin: boolean;
  blocked: boolean;
  onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [onTime, setOnTime] = useState("");
  const [accepted, setAccepted] = useState("");
  const [months, setMonths] = useState(String(policy.reviewEveryMonths));
  const save = useMutation({
    mutationFn: () =>
      api(`/api/orgs/${orgId}/supplier-receipts/settings`, {
        method: "PUT",
        json: {
          onTimeMin: markInput(onTime),
          acceptedMin: markInput(accepted),
          reviewEveryMonths: Number(months),
        },
      }),
    onSuccess: () => {
      setOpen(false);
      onSaved();
    },
  });
  const start = () => {
    setOnTime(policy.onTimeMin === null ? "" : String(policy.onTimeMin));
    setAccepted(policy.acceptedMin === null ? "" : String(policy.acceptedMin));
    setMonths(String(policy.reviewEveryMonths));
    setOpen(true);
  };
  return (
    <div className="mb-3 rounded border border-stone-200 p-2 text-sm" data-testid="pass-marks">
      <p>
        Your pass marks: on time <strong>{markText(policy.onTimeMin)}</strong>, accepted{" "}
        <strong>{markText(policy.acceptedMin)}</strong>; each supplier reviewed every{" "}
        <strong>{policy.reviewEveryMonths} months</strong>.{" "}
        {isAdmin && !open && (
          <button type="button" className="text-xs underline" onClick={start}>
            Change
          </button>
        )}
      </p>
      <p className="text-xs text-stone-600">
        The marks are yours (or your customer's): the app sets none and only flags a supplier below
        one. AS9100D asks for a periodic review of each supplier's conformity and on-time delivery.{" "}
        <a
          className="underline"
          href={`/api/orgs/${orgId}/suppliers/performance-reviews/export.csv`}
          data-testid="reviews-csv"
        >
          Download every review (CSV)
        </a>
      </p>
      {open && (
        <form
          className="mt-2 grid gap-2 sm:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <Field label="On time at least (%)" hint="Blank for no mark.">
            <input
              type="number"
              min={0}
              max={100}
              step="any"
              className={inputCls}
              value={onTime}
              onChange={(e) => setOnTime(e.target.value)}
            />
          </Field>
          <Field label="Accepted at least (%)" hint="Blank for no mark.">
            <input
              type="number"
              min={0}
              max={100}
              step="any"
              className={inputCls}
              value={accepted}
              onChange={(e) => setAccepted(e.target.value)}
            />
          </Field>
          <Field label="Review each supplier every">
            <select className={inputCls} value={months} onChange={(e) => setMonths(e.target.value)}>
              {REVIEW_MONTH_CHOICES.map((m) => (
                <option key={m} value={m}>
                  {m} months
                </option>
              ))}
            </select>
          </Field>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-3">
            <button type="submit" className={btnCls} disabled={save.isPending || blocked}>
              Save marks
            </button>
            <button type="button" className={btnGhostCls} onClick={() => setOpen(false)}>
              Cancel
            </button>
            {blocked && (
              <span className="text-xs text-stone-700">
                Pass marks are part of the Level 2 + Quality plan.
              </span>
            )}
          </div>
          <ErrorText error={save.error} />
        </form>
      )}
    </div>
  );
}

/** One supplier's review state in the performance table, with the form to record a review. */
function ReviewCell({
  orgId,
  status,
  policy,
  today,
  canEdit,
  blocked,
  onSaved,
}: {
  orgId: string;
  status: SupplierReviewStatus | undefined;
  policy: ReviewPolicy;
  today: string;
  canEdit: boolean;
  blocked: boolean;
  onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [on, setOn] = useState(today);
  const [note, setNote] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: () =>
      api(`/api/orgs/${orgId}/suppliers/${status?.supplierId}/performance-review`, {
        method: "POST",
        json: { reviewedOn: on, note },
      }),
    onSuccess: () => {
      setOpen(false);
      setNote("");
      qc.invalidateQueries({ queryKey: ["supplier-reviews", orgId, status?.supplierId] });
      onSaved();
    },
  });
  if (!status) return null;
  return (
    <div className="text-xs">
      {status.flags.map((f) => (
        <span key={f} className="block text-amber-900">
          {reviewFlagText(f, policy)}
        </span>
      ))}
      {status.reviewedOn && <span className="block text-stone-600">Last {status.reviewedOn}</span>}
      {status.nextReviewOn && !status.flags.includes("review_overdue") && (
        <span className={`block ${status.dueSoon ? "text-amber-900" : "text-stone-500"}`}>
          Next {status.nextReviewOn}
        </span>
      )}
      {status.reviewedOn && (
        <button
          type="button"
          className="block underline"
          aria-expanded={showHistory}
          onClick={() => setShowHistory((v) => !v)}
        >
          {showHistory ? "Hide reviews" : "All reviews"}
        </button>
      )}
      {showHistory && <ReviewHistoryList orgId={orgId} supplierId={status.supplierId} />}
      {canEdit && !open && (
        <button type="button" className="underline" onClick={() => setOpen(true)}>
          Record review
        </button>
      )}
      {open && (
        <form
          className="mt-1 space-y-1"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <input
            type="date"
            aria-label="Review date"
            className={inputCls}
            max={today}
            value={on}
            required
            onChange={(e) => setOn(e.target.value)}
          />
          <textarea
            aria-label="Decision"
            className={inputCls}
            rows={2}
            placeholder="Kept approved; asked for a corrective action on late deliveries"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="flex gap-2">
            <button type="submit" className="underline" disabled={save.isPending || blocked}>
              Save review
            </button>
            <button type="button" className="underline" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
          {blocked && <span className="block">Part of the Level 2 + Quality plan.</span>}
          <ErrorText error={save.error} />
        </form>
      )}
    </div>
  );
}

interface ReviewHistory {
  supplierId: string;
  supplierName: string;
  items: { id: string; reviewedOn: string; note: string }[];
}

/** Every review recorded for one supplier, newest first (ISO 9001 8.4.1 retained evaluations). */
export function ReviewHistoryList({ orgId, supplierId }: { orgId: string; supplierId: string }) {
  const q = useQuery({
    queryKey: ["supplier-reviews", orgId, supplierId],
    queryFn: () =>
      api<ReviewHistory>(`/api/orgs/${orgId}/suppliers/${supplierId}/performance-reviews`),
  });
  if (q.isPending) return <span className="block text-stone-500">Loading reviews…</span>;
  if (q.error) return <ErrorText error={q.error} />;
  if (!q.data.items.length) return <span className="block text-stone-500">No reviews yet.</span>;
  return (
    <ol className="mt-1 space-y-1" aria-label={`Reviews of ${q.data.supplierName}`}>
      {q.data.items.map((r) => (
        <li key={r.id}>
          <span className="font-medium">{r.reviewedOn}</span>
          {r.note ? ` ${r.note}` : " (no decision written)"}
        </li>
      ))}
    </ol>
  );
}

function lateText(r: Pick<ReceiptItem, "dueOn" | "receivedOn">) {
  const d = daysLate(r);
  if (d === null) return "No date promised";
  if (d > 0) return `${d} ${d === 1 ? "day" : "days"} late`;
  return d === 0 ? "On the day" : `${-d} ${d === -1 ? "day" : "days"} early`;
}

export function ReceiptsCard({
  orgId,
  info,
  suppliers,
  onUpgrade,
}: {
  orgId: string;
  info: OrgInfo;
  suppliers: { id: string; name: string }[];
  onUpgrade: () => void;
}) {
  const qc = useQueryClient();
  const canEdit = info.role !== "viewer";
  const isAdmin = info.role === "owner" || info.role === "admin";
  const list = useQuery({
    queryKey: ["supplier-receipts", orgId],
    queryFn: () => api<ReceiptsResponse>(`/api/orgs/${orgId}/supplier-receipts`),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["supplier-receipts", orgId] });
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const data = list.data;
  const reset = () => {
    setForm({ ...EMPTY, receivedOn: data?.today ?? "" });
    setEditing(null);
  };
  const payload = () => ({
    supplierId: form.supplierId,
    poRef: form.poRef,
    item: form.item,
    dueOn: form.dueOn,
    receivedOn: form.receivedOn || data?.today || "",
    quantity: Number(form.quantity),
    rejectedQty: Number(form.rejectedQty || "0"),
    ncrRef: form.ncrRef,
    notes: form.notes,
  });
  const save = useMutation({
    mutationFn: () =>
      editing
        ? api(`/api/orgs/${orgId}/supplier-receipts/${editing}`, {
            method: "PATCH",
            json: payload(),
          })
        : api(`/api/orgs/${orgId}/supplier-receipts`, { method: "POST", json: payload() }),
    onSuccess: () => {
      reset();
      refresh();
      qc.invalidateQueries({ queryKey: ["quality-objectives", orgId] });
      qc.invalidateQueries({ queryKey: ["reviews", orgId] });
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) =>
      api(`/api/orgs/${orgId}/supplier-receipts/${id}`, { method: "DELETE" }),
    onSuccess: refresh,
  });
  const startEdit = (r: ReceiptItem) => {
    setEditing(r.id);
    setForm({
      supplierId: r.supplierId,
      poRef: r.poRef,
      item: r.item,
      dueOn: r.dueOn,
      receivedOn: r.receivedOn,
      quantity: String(r.quantity),
      rejectedQty: String(r.rejectedQty),
      ncrRef: r.ncrRef,
      notes: r.notes,
    });
  };
  const name = (id: string) => suppliers.find((s) => s.id === id)?.name ?? "—";
  const blocked = !info.plan.quality;
  const rejected = Number(form.rejectedQty || "0");
  return (
    <Card
      title="Receiving log"
      actions={
        <div className="flex flex-wrap gap-2">
          {canEdit && !importing && suppliers.length > 0 && (
            <button type="button" className={btnGhostCls} onClick={() => setImporting(true)}>
              Import a receiving log
            </button>
          )}
          {data && data.total > 0 && (
            <a className={btnGhostCls} href={`/api/orgs/${orgId}/supplier-receipts/export.csv`}>
              Download CSV
            </a>
          )}
        </div>
      }
    >
      <ErrorText error={list.error} />
      {importing && data && (
        <div className="mb-4">
          <ReceiptImport
            orgId={orgId}
            today={data.today}
            canAdd={info.plan.quality}
            onUpgrade={isAdmin ? onUpgrade : undefined}
            onImported={() => {
              refresh();
              qc.invalidateQueries({ queryKey: ["quality-objectives", orgId] });
              qc.invalidateQueries({ queryKey: ["reviews", orgId] });
            }}
            onClose={() => setImporting(false)}
          />
        </div>
      )}
      <p className="mb-3 text-sm text-stone-700">
        Each delivery from a supplier: the date the PO promised, the date it came in, and the pieces
        you rejected at receiving inspection. Each supplier's on-time and accepted figures work
        themselves out, a quality objective can fill from them, and the management review's supplier
        performance input counts them. Set your own pass marks and each supplier is flagged when it
        falls below one or its periodic review is due.
      </p>
      {data && (
        <PassMarks
          orgId={orgId}
          policy={data.policy}
          isAdmin={isAdmin}
          blocked={blocked}
          onSaved={() => {
            refresh();
            qc.invalidateQueries({ queryKey: ["reviews", orgId] });
          }}
        />
      )}
      {data && data.performance.length > 0 && (
        <div className="mb-4 overflow-x-auto">
          <p className="mb-1 text-xs text-stone-600">
            {data.window.from} to {data.window.to}, worst first. Only deliveries with a promised
            date count for on time.
          </p>
          <table className="w-full text-left text-sm" data-testid="supplier-performance">
            <thead className="text-xs uppercase text-stone-500">
              <tr>
                <th className="py-1 pr-2">Supplier</th>
                <th className="pr-2">Deliveries</th>
                <th className="pr-2">On time</th>
                <th className="pr-2">Late (mean days)</th>
                <th className="pr-2">Accepted</th>
                <th className="pr-2">Rejected pieces</th>
                <th className="pr-2">Review</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {data.performance.map((p) => (
                <tr key={p.supplierId} className="align-top">
                  <td className="py-1.5 pr-2">{name(p.supplierId)}</td>
                  <td className="pr-2">{p.receipts}</td>
                  <td className="pr-2">
                    {pctText(p.onTimePct)}
                    {p.withDue > 0 && (
                      <span className="block text-xs text-stone-500">
                        {p.onTime} of {p.withDue}
                      </span>
                    )}
                  </td>
                  <td className="pr-2">
                    {p.late}
                    {p.meanDaysLate !== null && ` (${p.meanDaysLate})`}
                  </td>
                  <td className="pr-2">{pctText(p.acceptedPct)}</td>
                  <td className="pr-2">
                    {p.rejected} of {p.pieces}
                    {p.rejectedWithoutNcr > 0 && (
                      <span className="block text-xs text-amber-900">
                        {p.rejectedWithoutNcr} with no NCR named
                      </span>
                    )}
                  </td>
                  <td className="pr-2">
                    <ReviewCell
                      orgId={orgId}
                      status={data.reviews.find((r) => r.supplierId === p.supplierId)}
                      policy={data.policy}
                      today={data.today}
                      canEdit={canEdit}
                      blocked={blocked}
                      onSaved={() => {
                        refresh();
                        qc.invalidateQueries({ queryKey: ["suppliers", orgId] });
                        qc.invalidateQueries({ queryKey: ["reviews", orgId] });
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && data.items.length === 0 && (
        <p className="mb-3 text-sm text-stone-600">No deliveries logged yet.</p>
      )}
      {data && data.items.length > 0 && (
        <div className="mb-4 overflow-x-auto">
          <table className="w-full text-left text-sm" data-testid="receipts">
            <thead className="text-xs uppercase text-stone-500">
              <tr>
                <th className="py-1 pr-2">Received</th>
                <th className="pr-2">Supplier and PO</th>
                <th className="pr-2">Item</th>
                <th className="pr-2">Against promise</th>
                <th className="pr-2">Qty (rejected)</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {data.items.map((r) => (
                <tr key={r.id} className="align-top">
                  <td className="py-1.5 pr-2 whitespace-nowrap">{r.receivedOn}</td>
                  <td className="pr-2">
                    {r.supplierName}
                    {r.poRef && <span className="block text-xs text-stone-500">{r.poRef}</span>}
                  </td>
                  <td className="pr-2 text-xs">{r.item}</td>
                  <td
                    className={`pr-2 text-xs ${(daysLate(r) ?? 0) > 0 ? "text-red-800" : "text-stone-700"}`}
                  >
                    {lateText(r)}
                  </td>
                  <td className="pr-2 text-xs">
                    {r.quantity}
                    {r.rejectedQty > 0 && (
                      <span className="text-red-800">
                        {" "}
                        ({r.rejectedQty}
                        {r.ncrRef ? `, ${r.ncrRef}` : ""})
                      </span>
                    )}
                  </td>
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
                    {canEdit && (
                      <button
                        type="button"
                        className="text-xs text-red-700 underline"
                        onClick={() => remove.mutate(r.id)}
                      >
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.total > data.items.length && (
            <p className="mt-1 text-xs text-stone-500">
              The latest {data.items.length} of {data.total}; the CSV has them all.
            </p>
          )}
        </div>
      )}
      {canEdit && data && suppliers.length === 0 && (
        <p className="text-sm text-stone-600">Add a supplier above to log its deliveries.</p>
      )}
      {canEdit && data && suppliers.length > 0 && (
        <form
          className="grid gap-3 border-t border-stone-200 pt-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <p className="text-sm font-medium sm:col-span-2">
            {editing ? "Edit delivery" : "Log a delivery"}
          </p>
          <Field label="Supplier">
            <select
              className={inputCls}
              value={form.supplierId}
              required
              onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
            >
              <option value="">Choose…</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="PO number">
            <input
              className={inputCls}
              value={form.poRef}
              placeholder="PO 1042"
              onChange={(e) => setForm({ ...form, poRef: e.target.value })}
            />
          </Field>
          <Field label="What came in">
            <input
              className={inputCls}
              value={form.item}
              placeholder="6061-T6 bar 1.5 in, or anodize on 7731-02"
              onChange={(e) => setForm({ ...form, item: e.target.value })}
            />
          </Field>
          <Field label="Date promised" hint="From the PO or the supplier's acknowledgement.">
            <input
              type="date"
              className={inputCls}
              value={form.dueOn ?? ""}
              onChange={(e) => setForm({ ...form, dueOn: e.target.value || null })}
            />
          </Field>
          <Field label="Date received">
            <input
              type="date"
              className={inputCls}
              max={data.today}
              value={form.receivedOn || data.today}
              required
              onChange={(e) => setForm({ ...form, receivedOn: e.target.value })}
            />
          </Field>
          <Field label="Quantity received">
            <input
              type="number"
              min={1}
              step={1}
              className={inputCls}
              value={form.quantity}
              required
              onChange={(e) => setForm({ ...form, quantity: e.target.value })}
            />
          </Field>
          <Field label="Rejected at receiving">
            <input
              type="number"
              min={0}
              step={1}
              className={inputCls}
              value={form.rejectedQty}
              onChange={(e) => setForm({ ...form, rejectedQty: e.target.value })}
            />
          </Field>
          {rejected > 0 && (
            <Field label="NCR" hint="The NCR raised for the rejected pieces, from the NCR log.">
              <input
                className={inputCls}
                value={form.ncrRef}
                placeholder="NCR-0012"
                onChange={(e) => setForm({ ...form, ncrRef: e.target.value })}
              />
            </Field>
          )}
          <Field label="Notes">
            <textarea
              className={inputCls}
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </Field>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <button type="submit" className={btnCls} disabled={save.isPending || blocked}>
              {editing ? "Save changes" : "Log delivery"}
            </button>
            {editing && (
              <button type="button" className={btnGhostCls} onClick={reset}>
                Cancel
              </button>
            )}
            {blocked && (
              <span className="text-xs text-stone-700">
                Logging deliveries is part of the Level 2 + Quality plan.{" "}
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
