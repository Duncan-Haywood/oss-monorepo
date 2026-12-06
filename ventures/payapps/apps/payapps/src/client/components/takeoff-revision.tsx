// "Compare a revised takeoff": the plans changed, the takeoff was re-run, and the estimator needs
// the difference. The revised material list (the takeoff's CSV, a supplier's sheet, pasted rows) is
// read in this browser by the estimate import and compared with the bid's lines
// (src/shared/takeoff-revision.ts). An open estimate takes the revised lines into its editor (saved
// with "Save lines" as usual); a won one becomes a pending change order on the job, one item per bid
// item whose price moved, priced with the bid's own tax and markup.

import type { Alternates, EstimateLineInput, EstimateRates } from "@shared/estimate";
import {
  type EstimateImportResult,
  importEstimateFile,
  readEstimatePaste,
} from "@shared/estimate-import";
import { COST_CATEGORY_LABELS } from "@shared/job-cost";
import { formatCents } from "@shared/money";
import {
  type ChangeOrderItemInput,
  changeOrderItemsFromRevision,
  compareTakeoff,
  revisionDescription,
  type SovLineRef,
  type TakeoffRevision,
} from "@shared/takeoff-revision";
import { nextChangeOrderNumber } from "@shared/tm-tickets";
import { formatQuantity, formatUnitPrice } from "@shared/unit-price";
import { useState } from "react";
import { KeptTakeoffPlan } from "./kept-takeoff-plan";

const KIND_LABEL = { added: "Added", removed: "Removed", changed: "Changed" } as const;
const signed = (c: number) => (c > 0 ? `+${formatCents(c)}` : formatCents(c));

export interface RevisionChangeOrder {
  number: string;
  description: string;
  items: ChangeOrderItemInput[];
}

export function TakeoffRevisionPanel(props: {
  /** "EST-0007", named in the change order's description. */
  label: string;
  /** The bid's lines (an open estimate: the editor's, as typed). */
  bidLines: EstimateLineInput[];
  rates: EstimateRates;
  alternates: Alternates;
  /** Won: the alternates the GC accepted, and the job's lines and change order numbers. */
  won?: {
    accepted: string[];
    sov: SovLineRef[];
    changeOrderNumbers: string[];
    onChangeOrder: (co: RevisionChangeOrder) => void;
    pending: boolean;
    created: boolean;
    /** The plan has job costing: approving the change order moves the job's cost budgets. */
    budgets?: boolean;
  };
  /** Open estimate: put the revised lines in the editor. */
  onApply?: (lines: EstimateLineInput[]) => void;
  /** The estimate's takeoff-plan route: a plan kept there re-runs without a file. */
  planPath?: string;
}) {
  const { won } = props;
  const [open, setOpen] = useState(false);
  const [reading, setReading] = useState(false);
  const [paste, setPaste] = useState("");
  const [bidItem, setBidItem] = useState("Base bid");
  const [removeMissing, setRemoveMissing] = useState(false);
  const [scaleLabor, setScaleLabor] = useState(false);
  const [read, setRead] = useState<EstimateImportResult | null>(null);
  const [number, setNumber] = useState<string | null>(null);
  const [applied, setApplied] = useState(false);
  const [takeoffNotes, setTakeoffNotes] = useState<string[]>([]);
  const [planChanges, setPlanChanges] = useState<string[]>([]);

  if (!open)
    return (
      <button type="button" className="btn-secondary" onClick={() => setOpen(true)}>
        Compare a revised takeoff
      </button>
    );

  const options = {
    defaultBidItem: bidItem.trim() || "Base bid",
    defaultCategory: "material" as const,
  };
  const show = (r: EstimateImportResult, notes: string[] = [], changes: string[] = []) => {
    setRead(r);
    setTakeoffNotes(notes);
    setPlanChanges(changes);
    setApplied(false);
  };
  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setReading(true);
    try {
      show(await importEstimateFile(file.name, new Uint8Array(await file.arrayBuffer()), options));
    } finally {
      setReading(false);
    }
  };
  const rev: TakeoffRevision | null = read?.ok
    ? compareTakeoff(props.bidLines, read.lines, props.rates, {
        alternates: props.alternates,
        accepted: won?.accepted ?? [],
        removeMissingItems: removeMissing,
        scaleLabor,
      })
    : null;
  const coItems = rev && won ? changeOrderItemsFromRevision(rev, won.sov) : [];
  const coBudgetCents = coItems.reduce((s, i) => s + (i.budgetCents ?? 0), 0);
  const coNumber = number ?? (won ? nextChangeOrderNumber(won.changeOrderNumbers) : "");

  return (
    <div className="mt-3 space-y-2 rounded border border-slate-200 p-3">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">Compare a revised takeoff</h3>
        <button
          type="button"
          className="text-xs text-slate-500 underline"
          onClick={() => setOpen(false)}
        >
          Close
        </button>
      </div>
      <p className="text-sm text-slate-600">
        The plans changed and the takeoff was re-run? Choose the revised material list (the
        takeoff's CSV, or any sheet the import reads) and see what moved against this bid. A line on
        both keeps the bid's unit cost, a new line takes the file's, and a line the file no longer
        has comes off at its bid cost. Only the categories in the file are compared, so typed labor
        stays as bid unless you scale it with each bid item's material.{" "}
        {won
          ? "The difference becomes a pending change order on the job, with the bid's tax and markup."
          : "Apply it to put the revised lines in the editor, then Save lines."}{" "}
        The file is read in this browser and never uploaded.
      </p>
      {props.planPath && <KeptTakeoffPlan path={props.planPath} options={options} onRead={show} />}
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label className="block">
          <span className="text-xs text-slate-500">Bid item when the sheet has none</span>
          <input className="input" value={bidItem} onChange={(e) => setBidItem(e.target.value)} />
        </label>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={removeMissing}
            onChange={(e) => setRemoveMissing(e.target.checked)}
          />
          <span>Take off bid items the file has no rows for</span>
        </label>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={scaleLabor}
            onChange={(e) => setScaleLabor(e.target.checked)}
          />
          <span>Scale labor with each bid item's material</span>
        </label>
        <input
          type="file"
          aria-label="Revised takeoff"
          accept=".xlsx,.xlsm,.csv,.tsv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          onChange={(e) => void onFile(e.target.files?.[0])}
          disabled={reading}
        />
      </div>
      <textarea
        className="input h-20 w-full font-mono text-xs"
        aria-label="Revised takeoff rows"
        placeholder={"section,item,size,length,qty,unit\nFraming,Stud,2x4,8 ft,146,pcs"}
        value={paste}
        onChange={(e) => setPaste(e.target.value)}
      />
      <button
        type="button"
        className="btn-secondary"
        disabled={!paste.trim()}
        onClick={() => show(readEstimatePaste(paste, options))}
      >
        Compare pasted rows
      </button>
      {reading && <p className="text-sm text-slate-500">Reading…</p>}
      {read && !read.ok && <p className="text-sm text-red-700">{read.error}</p>}
      {rev && (
        <div className="space-y-2">
          <p className="text-sm">
            {rev.changes.length === 0
              ? `Nothing moved: ${rev.unchanged} line${rev.unchanged === 1 ? "" : "s"} match the bid.`
              : `${rev.changes.length} line${rev.changes.length === 1 ? "" : "s"} moved, ${rev.unchanged} unchanged. Price change: ${signed(rev.priceDeltaCents)} (cost ${signed(rev.costDeltaCents)}).`}
          </p>
          {takeoffNotes.map((n) => (
            <p key={`takeoff-${n}`} className="text-xs text-slate-600">
              Takeoff: {n}
            </p>
          ))}
          {rev.notes.map((n) => (
            <p key={n} className="text-xs text-slate-600">
              {n}
            </p>
          ))}
          {rev.changes.length > 0 && (
            <div className="max-h-96 overflow-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="text-left text-slate-500">
                    <th>Change</th>
                    <th>Bid item</th>
                    <th>Category</th>
                    <th>Description</th>
                    <th className="text-right">Bid qty</th>
                    <th className="text-right">Revised qty</th>
                    <th>Unit</th>
                    <th className="text-right">Unit cost</th>
                    <th className="text-right">Cost change</th>
                    <th>Check</th>
                  </tr>
                </thead>
                <tbody>
                  {rev.changes.map((c) => (
                    <tr
                      key={`${c.kind}-${c.bidItem}-${c.category}-${c.description}-${c.unit}`}
                      className="border-t border-slate-100 align-top"
                    >
                      <td>{KIND_LABEL[c.kind]}</td>
                      <td>{c.bidItem}</td>
                      <td>{COST_CATEGORY_LABELS[c.category]}</td>
                      <td>{c.description}</td>
                      <td className="text-right tabular-nums">{formatQuantity(c.beforeMilli)}</td>
                      <td className="text-right tabular-nums">{formatQuantity(c.afterMilli)}</td>
                      <td>{c.unit ?? ""}</td>
                      <td className="text-right tabular-nums">
                        {formatUnitPrice(c.unitCostMicros)}
                      </td>
                      <td className="text-right tabular-nums">{signed(c.costDeltaCents)}</td>
                      <td className="text-xs text-amber-700">
                        {c.flags.map((f) => (
                          <div key={f}>{f}</div>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {rev.items.length > 0 && (
            <table className="text-sm">
              <thead>
                <tr className="text-left text-slate-500">
                  <th className="pr-4">Bid item</th>
                  <th className="pr-4 text-right">Cost</th>
                  <th className="pr-4 text-right">Tax</th>
                  <th className="pr-4 text-right">Markup</th>
                  <th className="text-right">Price change</th>
                </tr>
              </thead>
              <tbody>
                {rev.items.map((i) => (
                  <tr key={i.bidItem} className={i.inJob ? "" : "text-slate-400"}>
                    <td className="pr-4">
                      {i.bidItem}
                      {i.isNew ? " (new)" : ""}
                      {i.inJob ? "" : " (alternate not in the job)"}
                    </td>
                    <td className="pr-4 text-right tabular-nums">{signed(i.costDeltaCents)}</td>
                    <td className="pr-4 text-right tabular-nums">{signed(i.taxDeltaCents)}</td>
                    <td className="pr-4 text-right tabular-nums">{signed(i.markupDeltaCents)}</td>
                    <td className="text-right tabular-nums">{signed(i.priceDeltaCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {props.onApply && rev.changes.length > 0 && (
            <div>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  props.onApply?.(rev.lines);
                  setApplied(true);
                }}
              >
                Apply to the estimate's lines
              </button>
              {applied && (
                <p className="text-sm text-emerald-700">
                  The editor has the revised lines. Check them, then Save lines.
                </p>
              )}
            </div>
          )}
          {won && coItems.length > 0 && (
            <div className="flex flex-wrap items-end gap-3 text-sm">
              <label className="block">
                <span className="text-xs text-slate-500">Change order number</span>
                <input
                  className="input w-28"
                  value={coNumber}
                  maxLength={30}
                  onChange={(e) => setNumber(e.target.value)}
                />
              </label>
              <button
                type="button"
                className="btn"
                disabled={won.pending || !coNumber.trim()}
                onClick={() =>
                  won.onChangeOrder({
                    number: coNumber.trim(),
                    description: revisionDescription(rev, props.label, planChanges),
                    items: coItems,
                  })
                }
              >
                Create pending change order for {signed(rev.priceDeltaCents)}
              </button>
              {won.budgets && coBudgetCents !== 0 && (
                <p className="w-full text-xs text-slate-500" data-testid="revision-budget-note">
                  When the GC approves it, the job's cost budgets move by {signed(coBudgetCents)}{" "}
                  (the cost with tax, by cost type), so the job-cost report counts the new scope
                  against a budget that includes it.
                </p>
              )}
              {won.created && (
                <span className="text-emerald-700">
                  Change order {coNumber} is on the job, pending. Send it to the GC from the job
                  page.
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
