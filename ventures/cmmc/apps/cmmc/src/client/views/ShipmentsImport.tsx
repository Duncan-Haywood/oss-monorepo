// Fill an on-time delivery objective from a shipments export: the shop chooses the order lines its ERP
// or shipping log exports (.xlsx or CSV), previews each ended month's figure with the late lines named
// and the typed results it would replace, optionally for one customer or with a few days' grace, and
// applies it. A workbook is read here in the browser and only the chosen sheet is sent as CSV; the
// server reads that text (src/shared/shipments-import.ts, services/quality-objectives).

import { gridToCsv, looksLikeWorkbook } from "@shared/controls/sheet-csv";
import { figure } from "@shared/quality-objectives";
import { MAX_GRACE_DAYS, type ShipmentColumnKind, shipmentLinesIn } from "@shared/shipments-import";
import { readXlsx } from "@shared/xlsx";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../lib/api";
import { btnCls, btnGhostCls, ErrorText } from "../ui";

export interface ShipmentsPreview {
  columns: Record<ShipmentColumnKind, string | null>;
  dates: { order: "mdy" | "dmy"; source: "chosen" | "detected" | "default"; numeric: number };
  counted: number;
  linesRead: number;
  notShipped: number;
  customers: { name: string; key: string; lines: number }[];
  customer: string;
  months: {
    month: string;
    shipped: number;
    onTime: number;
    value: number;
    note: string;
    met: boolean;
    replaces: number | null;
  }[];
  issues: { line: number | null; message: string }[];
  applied: boolean;
}

const COLUMN_LABEL: Record<ShipmentColumnKind, string> = {
  promisedOn: "Promised date",
  shippedOn: "Ship date",
  ref: "Order / job",
  lineNo: "Line",
  customer: "Customer",
};

interface SheetOption {
  name: string;
  csv: string;
  rows: number;
}

export function ShipmentsImport({
  orgId,
  objectiveId,
  unit,
  today,
  canAdd,
  onImported,
  onClose,
}: {
  orgId: string;
  objectiveId: string;
  unit: string;
  today: string;
  /** On the quality plan: false shows the preview with a note instead of the button. */
  canAdd: boolean;
  onImported: () => void;
  onClose: () => void;
}) {
  const [csv, setCsv] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [fileError, setFileError] = useState<string | null>(null);
  const [sheets, setSheets] = useState<SheetOption[] | null>(null);
  const [sheetIdx, setSheetIdx] = useState(0);
  const [dateOrder, setDateOrder] = useState<"mdy" | "dmy" | undefined>(undefined);
  const [graceDays, setGraceDays] = useState(0);
  const [customer, setCustomer] = useState("");
  const run = useMutation({
    mutationFn: (v: {
      apply: boolean;
      csv: string | null;
      dateOrder?: "mdy" | "dmy";
      graceDays: number;
      customer: string;
    }) =>
      api<ShipmentsPreview>(
        `/api/orgs/${orgId}/quality-objectives/${objectiveId}/shipments-import`,
        { method: "POST", json: v },
      ),
    onSuccess: (p) => {
      if (p.applied) onImported();
    },
  });
  const ask = (
    apply: boolean,
    over: Partial<{ dateOrder: "mdy" | "dmy"; graceDays: number; customer: string }> = {},
  ) =>
    run.mutate({
      apply,
      csv,
      dateOrder: over.dateOrder ?? dateOrder,
      graceDays: over.graceDays ?? graceDays,
      customer: over.customer ?? customer,
    });
  const preview = run.data;
  const rowWord = sheets ? "Row" : "Line";
  const n = preview?.months.length ?? 0;
  const replacing = preview?.months.filter((m) => m.replaces !== null).length ?? 0;
  const summary = `${n} month${n === 1 ? "" : "s"}${replacing ? `, replacing ${replacing} typed in` : ""}`;
  return (
    <div className="space-y-3 rounded border border-stone-200 p-3 text-sm text-stone-800">
      <div className="flex items-start justify-between gap-2">
        <p className="font-medium">Fill from a shipments file</p>
        <button type="button" className={btnGhostCls} onClick={onClose}>
          Close
        </button>
      </div>
      <p>
        Export the order lines your ERP or shipping log already holds (.xlsx or CSV), with the date
        promised to the customer and the date each line shipped. Each month that has ended gets the
        share of lines shipped on or before the promised date, with the late ones named in its note.
        Lines with no ship date have not shipped and are left out; the current month waits until it
        ends. A workbook is read in this browser and only the sheet you pick is sent.
      </p>
      <input
        type="file"
        accept=".xlsx,.csv,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        aria-label="Shipments file"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          run.reset();
          setCsv(null);
          setSheets(null);
          setFileError(null);
          setCustomer("");
          if (!file) return;
          setFileName(file.name);
          const bytes = new Uint8Array(await file.arrayBuffer());
          if (!looksLikeWorkbook(bytes)) {
            setCsv(new TextDecoder().decode(bytes));
            return;
          }
          try {
            const options = (await readXlsx(bytes)).map((s) => {
              const text = gridToCsv(s.grid);
              return { name: s.name, csv: text, rows: shipmentLinesIn(text, today) };
            });
            let best = 0;
            options.forEach((o, i) => {
              if (o.rows > (options[best]?.rows ?? 0)) best = i;
            });
            setSheets(options);
            setSheetIdx(best);
            setCsv(options[best]?.csv ?? null);
          } catch (err) {
            setFileError(err instanceof Error ? err.message : "This workbook could not be read.");
          }
        }}
      />
      {fileError && (
        <p role="alert" className="text-red-700">
          {fileError}
        </p>
      )}
      {sheets && sheets.length > 1 && (
        <label className="flex flex-wrap items-center gap-2">
          <span>Sheet</span>
          <select
            className="rounded border border-stone-300 px-2 py-1"
            value={sheetIdx}
            onChange={(e) => {
              const idx = Number(e.target.value);
              run.reset();
              setSheetIdx(idx);
              setCsv(sheets[idx]?.csv ?? null);
            }}
          >
            {sheets.map((s, i) => (
              <option key={s.name} value={i}>
                {s.name} ({s.rows} shipped line{s.rows === 1 ? "" : "s"})
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="flex flex-wrap items-center gap-2">
        <span>Count as on time up to</span>
        <input
          type="number"
          aria-label="Days late still on time"
          className="w-16 rounded border border-stone-300 px-2 py-1"
          min={0}
          max={MAX_GRACE_DAYS}
          value={graceDays}
          onChange={(e) => {
            const g = Math.max(
              0,
              Math.min(MAX_GRACE_DAYS, Math.floor(Number(e.target.value) || 0)),
            );
            setGraceDays(g);
            if (preview && !preview.applied) ask(false, { graceDays: g });
          }}
        />
        <span>days after the promised date (0 unless your customer allows a window)</span>
      </label>
      {preview && preview.customers.length > 1 && (
        <label className="flex flex-wrap items-center gap-2">
          <span>Customer</span>
          <select
            aria-label="Customer"
            className="rounded border border-stone-300 px-2 py-1"
            value={customer}
            onChange={(e) => {
              setCustomer(e.target.value);
              if (!preview.applied) ask(false, { customer: e.target.value });
            }}
          >
            <option value="">Every customer</option>
            {preview.customers.map((c) => (
              <option key={c.key} value={c.key}>
                {c.name} ({c.lines} line{c.lines === 1 ? "" : "s"})
              </option>
            ))}
          </select>
          <span className="text-xs text-stone-500">
            for a prime that scores you on its own orders
          </span>
        </label>
      )}
      {preview && preview.dates.numeric > 0 && (
        <label className="flex flex-wrap items-center gap-2">
          <span>Dates like 03/04/2026 are</span>
          <select
            aria-label="Date order"
            className="rounded border border-stone-300 px-2 py-1"
            value={preview.dates.order}
            onChange={(e) => {
              const order = e.target.value as "mdy" | "dmy";
              setDateOrder(order);
              if (!preview.applied) ask(false, { dateOrder: order });
            }}
          >
            <option value="mdy">month/day/year</option>
            <option value="dmy">day/month/year</option>
          </select>
          {preview.dates.source === "detected" && (
            <span className="text-xs text-stone-500">(read from the file's own dates)</span>
          )}
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={btnCls}
          disabled={!csv || run.isPending}
          onClick={() => ask(false)}
        >
          Preview
        </button>
        {preview && !preview.applied && n > 0 && canAdd && (
          <button
            type="button"
            className={btnCls}
            disabled={run.isPending}
            onClick={() => {
              if (
                !replacing ||
                window.confirm(
                  `Replace ${replacing} result${replacing === 1 ? "" : "s"} typed in with the file's figures?`,
                )
              )
                ask(true);
            }}
          >
            Record ({summary})
          </button>
        )}
      </div>
      <ErrorText error={run.error} />
      {preview && !preview.applied && n > 0 && !canAdd && (
        <p role="note" className="rounded bg-brand-50 p-2 text-stone-800">
          Recording results needs the Level 2 + Quality plan.
        </p>
      )}
      {preview && (
        <div className="space-y-3">
          {preview.applied ? (
            <p role="status" className="rounded bg-emerald-50 p-2 text-emerald-900">
              Recorded from {fileName}: {summary}.
            </p>
          ) : (
            <p>
              {fileName}: {preview.linesRead} shipped line{preview.linesRead === 1 ? "" : "s"} read,{" "}
              {preview.counted} counted in {summary}
              {preview.notShipped ? `; ${preview.notShipped} not shipped yet, left out` : ""}.
            </p>
          )}
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 text-xs">
            {(Object.keys(COLUMN_LABEL) as ShipmentColumnKind[]).map((k) => (
              <div key={k} className="contents">
                <dt className="text-stone-500">{COLUMN_LABEL[k]}</dt>
                <dd>{preview.columns[k] ?? "not found"}</dd>
              </div>
            ))}
          </dl>
          {n > 0 && (
            <div className="max-h-80 overflow-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-stone-500">
                    <th className="py-1 pr-2">Month</th>
                    <th className="py-1 pr-2">On time</th>
                    <th className="py-1 pr-2">Result</th>
                    <th className="py-1 pr-2">Target met</th>
                    <th className="py-1">Replaces</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {preview.months.map((m) => (
                    <tr key={m.month} className="align-top" title={m.note}>
                      <td className="py-1 pr-2">{m.month}</td>
                      <td className="py-1 pr-2">
                        {m.onTime} of {m.shipped}
                      </td>
                      <td className="py-1 pr-2">{figure(m.value, unit)}</td>
                      <td className={`py-1 pr-2 ${m.met ? "text-green-800" : "text-amber-800"}`}>
                        {m.met ? "yes" : "no"}
                      </td>
                      <td className="py-1">
                        {m.replaces === null ? "" : figure(m.replaces, unit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {preview.issues.length > 0 && (
            <div>
              <p className="font-medium text-amber-800">
                Left out or noted ({preview.issues.length}):
              </p>
              <ul className="max-h-48 list-disc overflow-auto pl-5 text-xs text-amber-900">
                {preview.issues.map((i) => (
                  <li key={`${i.line}:${i.message}`}>
                    {i.line ? `${rowWord} ${i.line}: ` : ""}
                    {i.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
