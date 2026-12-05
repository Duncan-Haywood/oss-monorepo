// Nonconforming parts (ISO 9001 8.7): the NCR log. A form to log bad parts as they are found, each
// NCR's disposition, re-inspection and closing, "Raise a corrective action" for a problem worth fixing
// at the root, the parts that keep coming back, and the log as CSV. The checks run on the server
// (@shared/nonconforming); this view shows them. Readable on every plan; recording needs Level 2 +
// Quality.
import {
  ASK_CUSTOMER,
  DISPOSITION_LABEL,
  DISPOSITIONS,
  type Disposition,
  formatMoney,
  NCR_SOURCE_LABEL,
  NCR_SOURCES,
  NCR_STATUS_LABEL,
  type NcrCostSummary,
  type NcrSource,
  type NcrStatus,
  type PartRepeat,
  parseMoney,
  REINSPECT,
} from "@shared/nonconforming";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../lib/api";
import type { OrgInfo } from "../lib/types";
import { btnCls, btnGhostCls, Card, ErrorText, Field, inputCls } from "../ui";
import { FodLogCard } from "./FodLog";
import { NcrImport } from "./NcrImport";

export interface NcrItem {
  id: string;
  ref: string;
  foundOn: string;
  source: NcrSource;
  partNumber: string;
  partRev: string;
  jobRef: string;
  customer: string;
  supplier: string;
  quantity: number;
  description: string;
  containment: string;
  disposition: Disposition | null;
  dispositionBy: string;
  dispositionOn: string | null;
  customerApproval: string;
  dispositionNotes: string;
  reinspectedOn: string | null;
  reinspectedBy: string;
  closedOn: string | null;
  correctiveActionRef: string;
  costCents: number | null;
  status: NcrStatus;
  reminders: string[];
}

export interface NcrsResponse {
  today: string;
  items: NcrItem[];
  repeats: PartRepeat[];
  cost: NcrCostSummary;
}

/**
 * The cost box as typed: "" clears it, an amount is cents, anything else is an error the form shows
 * before sending (the server checks again).
 */
export function costFromInput(v: string): { cents: number | null } | { error: string } {
  if (!v.trim()) return { cents: null };
  const cents = parseMoney(v);
  return cents === null
    ? { error: "Give the cost as an amount, like 1250 or 1,250.50, or leave it empty." }
    : { cents };
}

const COST_HINT =
  "Optional, in your own currency: scrapped material and machine time, rework hours, sorting, re-inspection, freight";

const STATUS_TONE: Record<NcrStatus, string> = {
  awaiting_disposition: "bg-amber-100 text-amber-900",
  awaiting_reinspection: "bg-amber-50 text-amber-900",
  ready_to_close: "bg-sky-50 text-sky-900",
  closed: "bg-stone-100 text-stone-700",
};

/** The part as the log writes it: "1234-A rev C · job 5512". */
export function partLine(n: Pick<NcrItem, "partNumber" | "partRev" | "jobRef">): string {
  const part = n.partNumber ? `${n.partNumber}${n.partRev ? ` rev ${n.partRev}` : ""}` : "";
  const job = n.jobRef ? `job ${n.jobRef}` : "";
  return [part, job].filter(Boolean).join(" · ");
}

export function NcrsView({
  orgId,
  info,
  onUpgrade,
}: {
  orgId: string;
  info: OrgInfo;
  onUpgrade: () => void;
}) {
  const qc = useQueryClient();
  const canRecord = info.plan.quality && info.role !== "viewer";
  const isAdmin = info.role === "owner" || info.role === "admin";
  const key = ["ncrs", orgId];
  const list = useQuery({
    queryKey: key,
    queryFn: () => api<NcrsResponse>(`/api/orgs/${orgId}/ncrs`),
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: key });
    // A corrective action raised here shows in the Audits tab's log, and drafts of the review count NCRs.
    qc.invalidateQueries({ queryKey: ["audits", orgId] });
    qc.invalidateQueries({ queryKey: ["reviews", orgId] });
  };
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const canImport = info.role !== "viewer";
  const [showClosed, setShowClosed] = useState(false);
  const data = list.data;
  const open = data?.items.filter((n) => n.status !== "closed") ?? [];
  const closed = data?.items.filter((n) => n.status === "closed") ?? [];
  return (
    <div className="space-y-4">
      {!info.plan.quality && (
        <Card title="Read only on this plan">
          <p className="text-sm text-stone-700">
            Logging nonconforming parts needs the Level 2 + Quality plan. Everything recorded stays
            readable.{" "}
            {isAdmin ? (
              <button type="button" className="underline" onClick={onUpgrade}>
                See plans
              </button>
            ) : (
              "Ask an admin of this organization to upgrade."
            )}
          </p>
        </Card>
      )}
      {importing && data && (
        <NcrImport
          orgId={orgId}
          today={data.today}
          canAdd={info.plan.quality}
          onUpgrade={isAdmin ? onUpgrade : undefined}
          onImported={refresh}
          onClose={() => setImporting(false)}
        />
      )}
      <Card
        title="Nonconforming parts (ISO 9001 8.7)"
        actions={
          <div className="flex flex-wrap gap-2">
            {canImport && !importing && (
              <button type="button" className={btnGhostCls} onClick={() => setImporting(true)}>
                Import an NCR log
              </button>
            )}
            {data?.items.length ? (
              <a className={btnGhostCls} href={`/api/orgs/${orgId}/ncrs/export.csv`}>
                NCR log CSV
              </a>
            ) : null}
          </div>
        }
      >
        <ErrorText error={list.error} />
        <p className="mb-3 text-sm text-stone-700">
          The red-tag log. Log bad parts when they are found (at receiving, at the machine, at final
          inspection or when a customer sends them back), record what was decided and who decided
          it, and re-inspect what was reworked or repaired before it ships. The management review
          counts the log for its period, and a problem worth fixing at the root opens a corrective
          action in one click.
        </p>
        {data && data.items.length === 0 && (
          <p className="mb-3 text-sm text-stone-600">No NCRs logged yet.</p>
        )}
        {open.length > 0 && (
          <ul className="mb-3 divide-y divide-stone-100">
            {open.map((n) => (
              <NcrRow
                key={n.id}
                orgId={orgId}
                n={n}
                today={data?.today ?? ""}
                canRecord={canRecord}
                onChanged={refresh}
              />
            ))}
          </ul>
        )}
        {closed.length > 0 && (
          <div className="mb-3 text-sm">
            <button type="button" className="underline" onClick={() => setShowClosed(!showClosed)}>
              {showClosed ? "Hide" : "Show"} {closed.length} closed NCR
              {closed.length === 1 ? "" : "s"}
            </button>
            {showClosed && (
              <ul className="divide-y divide-stone-100">
                {closed.map((n) => (
                  <NcrRow
                    key={n.id}
                    orgId={orgId}
                    n={n}
                    today={data?.today ?? ""}
                    canRecord={canRecord}
                    onChanged={refresh}
                  />
                ))}
              </ul>
            )}
          </div>
        )}
        {canRecord &&
          data &&
          (adding ? (
            <NewNcr
              orgId={orgId}
              today={data.today}
              onDone={() => {
                setAdding(false);
                refresh();
              }}
              onCancel={() => setAdding(false)}
            />
          ) : (
            <button type="button" className={btnGhostCls} onClick={() => setAdding(true)}>
              Log nonconforming parts
            </button>
          ))}
      </Card>
      {data && data.repeats.length > 0 && (
        <Card title="Parts with more than one NCR in the last twelve months">
          <p className="mb-2 text-sm text-stone-700">
            The same part going wrong again is the usual sign that a corrective action is needed.
          </p>
          <ul className="text-sm">
            {data.repeats.map((r) => (
              <li key={r.part}>
                <span className="font-medium">{r.part}</span>: {r.ncrs} NCRs, {r.pieces} piece
                {r.pieces === 1 ? "" : "s"} ({r.refs.join(", ")})
              </li>
            ))}
          </ul>
        </Card>
      )}
      {data?.cost && data.cost.costed > 0 && <CostCard cost={data.cost} />}
      <FodLogCard orgId={orgId} info={info} onUpgrade={onUpgrade} />
    </div>
  );
}

/** The cost of the last twelve months: total, split, costliest parts, and a figure per month. */
export function CostCard({ cost }: { cost: NcrCostSummary }) {
  return (
    <Card title="Cost of nonconforming parts, last twelve months">
      <p className="mb-2 text-sm text-stone-700">
        <span className="font-medium">{formatMoney(cost.totalCents)}</span> on {cost.costed} of{" "}
        {cost.ncrs} NCR{cost.ncrs === 1 ? "" : "s"} found since {cost.from}
        {cost.costed < cost.ncrs
          ? `; ${cost.ncrs - cost.costed} carry no cost, so the real figure is higher`
          : ""}
        . Amounts are as entered, in your own currency. The management review shows the same figure
        for its period, and the months below can go straight into a scrap-cost quality objective.
      </p>
      <div className="grid gap-4 text-sm sm:grid-cols-3">
        <div>
          <h4 className="mb-1 font-medium text-stone-800">By disposition</h4>
          <ul>
            {cost.byDisposition.map((l) => (
              <li key={l.label}>
                {l.label}: {formatMoney(l.cents)} ({l.ncrs})
              </li>
            ))}
          </ul>
        </div>
        {cost.costliestParts.length > 0 && (
          <div>
            <h4 className="mb-1 font-medium text-stone-800">Costliest parts</h4>
            <ul>
              {cost.costliestParts.map((l) => (
                <li key={l.label}>
                  {l.label}: {formatMoney(l.cents)} ({l.ncrs} NCR{l.ncrs === 1 ? "" : "s"})
                </li>
              ))}
            </ul>
          </div>
        )}
        <div>
          <h4 className="mb-1 font-medium text-stone-800">By month found</h4>
          <table className="text-xs">
            <tbody>
              {cost.byMonth.map((l) => (
                <tr key={l.label}>
                  <td className="pr-3 text-stone-600">{l.label}</td>
                  <td className="text-right tabular-nums">{formatMoney(l.cents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Card>
  );
}

function NcrRow({
  orgId,
  n,
  today,
  canRecord,
  onChanged,
}: {
  orgId: string;
  n: NcrItem;
  today: string;
  canRecord: boolean;
  onChanged: () => void;
}) {
  const url = `/api/orgs/${orgId}/ncrs/${n.id}`;
  const [open, setOpen] = useState(false);
  const patch = useMutation({
    mutationFn: (body: Record<string, unknown>) => api(url, { method: "PATCH", json: body }),
    onSuccess: onChanged,
  });
  const raise = useMutation({
    mutationFn: () => api(`${url}/corrective-action`, { method: "POST", json: {} }),
    onSuccess: onChanged,
  });
  const remove = useMutation({
    mutationFn: () => api(url, { method: "DELETE" }),
    onSuccess: onChanged,
  });
  const closedRow = n.status === "closed";
  return (
    <li className="py-2 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium text-stone-900">
            {n.ref}{" "}
            <span className="font-normal text-stone-600">
              {n.foundOn} · {n.quantity} pc{n.quantity === 1 ? "" : "s"}
              {partLine(n) ? ` · ${partLine(n)}` : ""}
              {n.costCents !== null ? ` · cost ${formatMoney(n.costCents)}` : ""}
            </span>{" "}
            <span className={`ml-1 rounded px-1.5 py-0.5 text-xs ${STATUS_TONE[n.status]}`}>
              {NCR_STATUS_LABEL[n.status]}
            </span>
            {n.correctiveActionRef && (
              <span className="ml-1 text-xs text-stone-600">{n.correctiveActionRef}</span>
            )}
          </p>
          <p className="text-xs text-stone-700">{n.description}</p>
          {n.disposition && (
            <p className="text-xs text-stone-600">
              {DISPOSITION_LABEL[n.disposition]} ({n.dispositionBy}, {n.dispositionOn})
              {n.customerApproval ? `; customer approval ${n.customerApproval}` : ""}
            </p>
          )}
          {!closedRow &&
            n.reminders.map((r) => (
              <p key={r} className="text-xs text-amber-800">
                {r}
              </p>
            ))}
        </div>
        <button type="button" className={btnGhostCls} onClick={() => setOpen(!open)}>
          {open ? "Close" : canRecord && !closedRow ? "Update" : "Details"}
        </button>
      </div>
      {open && (
        <div className="mt-2 space-y-2 rounded border border-stone-200 p-3">
          <dl className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
            <dt className="text-stone-500">Found</dt>
            <dd>{NCR_SOURCE_LABEL[n.source]}</dd>
            {n.customer && (
              <>
                <dt className="text-stone-500">Customer</dt>
                <dd>{n.customer}</dd>
              </>
            )}
            {n.supplier && (
              <>
                <dt className="text-stone-500">Supplier</dt>
                <dd>{n.supplier}</dd>
              </>
            )}
            <dt className="text-stone-500">Containment</dt>
            <dd>{n.containment || "none recorded"}</dd>
            <dt className="text-stone-500">Cost</dt>
            <dd>{n.costCents !== null ? formatMoney(n.costCents) : "not recorded"}</dd>
            {n.reinspectedOn && (
              <>
                <dt className="text-stone-500">Re-inspected</dt>
                <dd>
                  {n.reinspectedOn} by {n.reinspectedBy}
                </dd>
              </>
            )}
            {n.closedOn && (
              <>
                <dt className="text-stone-500">Closed</dt>
                <dd>{n.closedOn}</dd>
              </>
            )}
          </dl>
          {canRecord && !closedRow && (
            <DispositionForm n={n} today={today} pending={patch.isPending} onSave={patch.mutate} />
          )}
          {canRecord && (
            <div className="flex flex-wrap gap-2">
              {n.status === "ready_to_close" && (
                <button
                  type="button"
                  className={btnCls}
                  disabled={patch.isPending}
                  onClick={() => patch.mutate({ closedOn: today })}
                >
                  Close NCR
                </button>
              )}
              {closedRow && (
                <button
                  type="button"
                  className={btnGhostCls}
                  onClick={() => patch.mutate({ closedOn: null })}
                >
                  Reopen
                </button>
              )}
              {!n.correctiveActionRef && (
                <button
                  type="button"
                  className={btnGhostCls}
                  disabled={raise.isPending}
                  onClick={() => raise.mutate()}
                >
                  Raise a corrective action
                </button>
              )}
              {!closedRow && !n.correctiveActionRef && (
                <button
                  type="button"
                  className={btnGhostCls}
                  onClick={() => {
                    if (window.confirm(`Delete ${n.ref}? Only for an NCR logged by mistake.`))
                      remove.mutate();
                  }}
                >
                  Delete
                </button>
              )}
            </div>
          )}
          <ErrorText error={patch.error ?? raise.error ?? remove.error} />
        </div>
      )}
    </li>
  );
}

function DispositionForm({
  n,
  today,
  pending,
  onSave,
}: {
  n: NcrItem;
  today: string;
  pending: boolean;
  onSave: (body: Record<string, unknown>) => void;
}) {
  const [f, setF] = useState({
    disposition: (n.disposition ?? "") as Disposition | "",
    dispositionBy: n.dispositionBy,
    dispositionOn: n.dispositionOn ?? today,
    customerApproval: n.customerApproval,
    dispositionNotes: n.dispositionNotes,
    containment: n.containment,
    reinspectedOn: n.reinspectedOn ?? "",
    reinspectedBy: n.reinspectedBy,
    cost: n.costCents !== null ? formatMoney(n.costCents) : "",
  });
  const [costError, setCostError] = useState("");
  const disp = f.disposition || null;
  const reinspect = !!disp && REINSPECT.includes(disp);
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        const cost = costFromInput(f.cost);
        if ("error" in cost) {
          setCostError(cost.error);
          return;
        }
        setCostError("");
        onSave({
          costCents: cost.cents,
          containment: f.containment,
          disposition: disp,
          dispositionBy: disp ? f.dispositionBy : "",
          dispositionOn: disp ? f.dispositionOn : null,
          customerApproval: f.customerApproval,
          dispositionNotes: f.dispositionNotes,
          reinspectedOn: reinspect && f.reinspectedOn ? f.reinspectedOn : null,
          reinspectedBy: reinspect ? f.reinspectedBy : "",
        });
      }}
    >
      <Field label="Containment" hint="Tagged, quarantined, other lots checked, line stopped">
        <input
          className={inputCls}
          value={f.containment}
          onChange={(e) => setF({ ...f, containment: e.target.value })}
        />
      </Field>
      <div className="grid gap-2 sm:grid-cols-3">
        <Field label="Disposition">
          <select
            className={inputCls}
            value={f.disposition}
            onChange={(e) => setF({ ...f, disposition: e.target.value as Disposition | "" })}
          >
            <option value="">Not decided yet</option>
            {DISPOSITIONS.map((d) => (
              <option key={d} value={d}>
                {DISPOSITION_LABEL[d]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Decided by">
          <input
            className={inputCls}
            disabled={!disp}
            value={f.dispositionBy}
            onChange={(e) => setF({ ...f, dispositionBy: e.target.value })}
          />
        </Field>
        <Field label="Decided on">
          <input
            className={inputCls}
            type="date"
            disabled={!disp}
            max={today}
            value={f.dispositionOn}
            onChange={(e) => setF({ ...f, dispositionOn: e.target.value })}
          />
        </Field>
      </div>
      {disp && ASK_CUSTOMER.includes(disp) && (
        <Field
          label="Customer approval"
          hint="Concession or deviation number, or how the customer agreed. Check the order's quality clauses."
        >
          <input
            className={inputCls}
            value={f.customerApproval}
            onChange={(e) => setF({ ...f, customerApproval: e.target.value })}
          />
        </Field>
      )}
      <Field label="Disposition notes">
        <input
          className={inputCls}
          value={f.dispositionNotes}
          onChange={(e) => setF({ ...f, dispositionNotes: e.target.value })}
        />
      </Field>
      <Field label="Cost of this NCR" hint={COST_HINT}>
        <input
          className={inputCls}
          inputMode="decimal"
          value={f.cost}
          onChange={(e) => setF({ ...f, cost: e.target.value })}
        />
      </Field>
      {costError && <p className="text-sm text-red-700">{costError}</p>}
      {reinspect && (
        <div className="grid gap-2 sm:grid-cols-2">
          <Field label="Re-inspected on" hint="Leave empty until the parts are checked again">
            <input
              className={inputCls}
              type="date"
              max={today}
              value={f.reinspectedOn}
              onChange={(e) => setF({ ...f, reinspectedOn: e.target.value })}
            />
          </Field>
          <Field label="Re-inspected by">
            <input
              className={inputCls}
              value={f.reinspectedBy}
              onChange={(e) => setF({ ...f, reinspectedBy: e.target.value })}
            />
          </Field>
        </div>
      )}
      <button type="submit" className={btnCls} disabled={pending}>
        Save
      </button>
    </form>
  );
}

function NewNcr({
  orgId,
  today,
  onDone,
  onCancel,
}: {
  orgId: string;
  today: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [f, setF] = useState({
    foundOn: today,
    source: "in_process" as NcrSource,
    partNumber: "",
    partRev: "",
    jobRef: "",
    customer: "",
    supplier: "",
    quantity: "1",
    description: "",
    containment: "",
    cost: "",
  });
  const [costError, setCostError] = useState("");
  const create = useMutation({
    mutationFn: (costCents: number | null) => {
      const { cost: _cost, ...rest } = f;
      return api(`/api/orgs/${orgId}/ncrs`, {
        method: "POST",
        json: { ...rest, quantity: Number(f.quantity), costCents },
      });
    },
    onSuccess: onDone,
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF({ ...f, [k]: e.target.value });
  return (
    <form
      className="space-y-3 rounded border border-stone-200 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        const cost = costFromInput(f.cost);
        if ("error" in cost) {
          setCostError(cost.error);
          return;
        }
        setCostError("");
        create.mutate(cost.cents);
      }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Found on">
          <input
            className={inputCls}
            type="date"
            required
            max={today}
            value={f.foundOn}
            onChange={set("foundOn")}
          />
        </Field>
        <Field label="Where">
          <select
            className={inputCls}
            value={f.source}
            onChange={(e) => setF({ ...f, source: e.target.value as NcrSource })}
          >
            {NCR_SOURCES.map((s) => (
              <option key={s} value={s}>
                {NCR_SOURCE_LABEL[s]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Pieces affected">
          <input
            className={inputCls}
            type="number"
            min={1}
            step={1}
            required
            value={f.quantity}
            onChange={set("quantity")}
          />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Part number">
          <input className={inputCls} value={f.partNumber} onChange={set("partNumber")} />
        </Field>
        <Field label="Rev">
          <input className={inputCls} value={f.partRev} onChange={set("partRev")} />
        </Field>
        <Field label="Job / work order / PO">
          <input className={inputCls} value={f.jobRef} onChange={set("jobRef")} />
        </Field>
        <Field label={f.source === "receiving" ? "Supplier" : "Customer"}>
          <input
            className={inputCls}
            value={f.source === "receiving" ? f.supplier : f.customer}
            onChange={set(f.source === "receiving" ? "supplier" : "customer")}
          />
        </Field>
      </div>
      <Field
        label="What is wrong"
        hint="The feature, the requirement and what was found: Ø12.00 +0.02/-0 bore measured 11.97"
      >
        <textarea
          className={inputCls}
          required
          rows={2}
          value={f.description}
          onChange={set("description")}
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Containment" hint="Tagged, quarantined, other lots checked">
          <input className={inputCls} value={f.containment} onChange={set("containment")} />
        </Field>
        <Field label="Cost" hint={COST_HINT}>
          <input className={inputCls} inputMode="decimal" value={f.cost} onChange={set("cost")} />
        </Field>
      </div>
      {costError && <p className="text-sm text-red-700">{costError}</p>}
      <ErrorText error={create.error} />
      <div className="flex gap-2">
        <button type="submit" className={btnCls} disabled={create.isPending}>
          Log NCR
        </button>
        <button type="button" className={btnGhostCls} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
