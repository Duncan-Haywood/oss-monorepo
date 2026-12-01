// Import a receiving log: a shop that keeps its deliveries in a spreadsheet (or this log's own CSV
// export) chooses the file, previews which deliveries would be added, matched to its suppliers, with
// each one against its promised date, and applies it. A workbook is read here in the browser and only
// the chosen sheet is sent as CSV; the server reads that text (src/shared/receipts-import.ts,
// services/suppliers/receipts-import.ts). The preview works on every plan; adding needs Level 2 +
// Quality.

import { gridToCsv, looksLikeWorkbook } from "@shared/controls/sheet-csv";
import { type ReceiptColumnKind, receiptRowsIn } from "@shared/receipts-import";
import { readXlsx } from "@shared/xlsx";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../lib/api";
import { btnCls, btnGhostCls, Card, ErrorText } from "../ui";

export interface ReceiptImportPreview {
  columns: Record<ReceiptColumnKind, string | null>;
  dates: { order: "mdy" | "dmy"; source: "chosen" | "detected" | "default"; numeric: number };
  changes: {
    line: number;
    supplierId: string;
    supplierName: string;
    poRef: string;
    item: string;
    dueOn: string | null;
    receivedOn: string;
    daysLate: number | null;
    quantity: number;
    rejectedQty: number;
    rejectedFrom: "file" | "accepted" | "none";
    ncrRef: string;
  }[];
  alreadyListed: number;
  unknownSuppliers: { name: string; rows: number }[];
  issues: { line: number | null; message: string }[];
  existing: number;
  max: number;
  applied: boolean;
}

const COLUMN_LABEL: Record<ReceiptColumnKind, string> = {
  receivedOn: "Date received",
  supplier: "Supplier",
  poRef: "PO",
  item: "Part or item",
  description: "Description",
  dueOn: "Date promised",
  quantity: "Quantity received",
  accepted: "Accepted",
  rejectedQty: "Rejected",
  result: "Result",
  ncrRef: "NCR",
  notes: "Notes",
};

interface SheetOption {
  name: string;
  csv: string;
  rows: number;
}

const against = (d: number | null) =>
  d === null ? "no date promised" : d > 0 ? `${d} d late` : "on time";

export function ReceiptImport({
  orgId,
  today,
  canAdd,
  onUpgrade,
  onImported,
  onClose,
}: {
  orgId: string;
  today: string;
  /** On the quality plan: false shows the preview with a note instead of the import button. */
  canAdd: boolean;
  onUpgrade?: () => void;
  onImported: () => void;
  onClose: () => void;
}) {
  const [csv, setCsv] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [fileError, setFileError] = useState<string | null>(null);
  const [sheets, setSheets] = useState<SheetOption[] | null>(null);
  const [sheetIdx, setSheetIdx] = useState(0);
  const [dateOrder, setDateOrder] = useState<"mdy" | "dmy" | undefined>(undefined);
  const sheetNote = sheets ? ` (${sheets[sheetIdx]?.name ?? "sheet"})` : "";
  const run = useMutation({
    mutationFn: (v: { apply: boolean; csv: string | null; dateOrder?: "mdy" | "dmy" }) =>
      api<ReceiptImportPreview>(`/api/orgs/${orgId}/supplier-receipts/import`, {
        method: "POST",
        json: v,
      }),
    onSuccess: (p) => {
      if (p.applied) onImported();
    },
  });
  const ask = (apply: boolean, order = dateOrder) => run.mutate({ apply, csv, dateOrder: order });
  const preview = run.data;
  const rowWord = sheets ? "Row" : "Line";
  const n = preview?.changes.length ?? 0;
  const late = preview?.changes.filter((c) => (c.daysLate ?? 0) > 0).length ?? 0;
  const summary = `${n} ${n === 1 ? "delivery" : "deliveries"}, ${late} late`;
  const overCap = preview ? preview.existing + n > preview.max : false;
  return (
    <Card
      title="Import a receiving log from a spreadsheet"
      actions={
        <button type="button" className={btnGhostCls} onClick={onClose}>
          Close
        </button>
      }
    >
      <div className="space-y-3 text-sm text-stone-800">
        <p>
          Choose the receiving log you keep now (.xlsx) or a CSV, such as this log's own export. A
          workbook is read in this browser and only the sheet you pick is sent. Each row needs the
          date received, the supplier and the quantity received. Suppliers are matched by name to
          the list above; a supplier that is not on it is left out, never added. Deliveries already
          in this log are left as they are.
        </p>
        <p className="text-stone-600">
          On time is worked out from a promised (or due) date column, never from an "on time" yes or
          no. Rejected pieces come from a rejected count, or from received minus accepted; a row
          that says rejected with no count is left out.
        </p>
        <input
          type="file"
          accept=".xlsx,.csv,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          aria-label="Receiving log file"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            run.reset();
            setCsv(null);
            setSheets(null);
            setFileError(null);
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
                return { name: s.name, csv: text, rows: receiptRowsIn(text, today) };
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
                  {s.name} ({s.rows} {s.rows === 1 ? "delivery" : "deliveries"})
                </option>
              ))}
            </select>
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
                if (!preview.applied) ask(false, order);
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
          {preview && !preview.applied && n > 0 && !overCap && canAdd && (
            <button
              type="button"
              className={btnCls}
              disabled={run.isPending}
              onClick={() => ask(true)}
            >
              Import ({summary})
            </button>
          )}
        </div>
        <ErrorText error={run.error} />
        {preview && !preview.applied && n > 0 && !canAdd && (
          <p role="note" className="rounded bg-brand-50 p-2 text-stone-800">
            Adding these to the receiving log needs the Level 2 + Quality plan.{" "}
            {onUpgrade && (
              <button type="button" className="underline" onClick={onUpgrade}>
                See plans
              </button>
            )}
          </p>
        )}
        {preview && (
          <div className="space-y-3">
            {preview.applied ? (
              <p role="status" className="rounded bg-emerald-50 p-2 text-emerald-900">
                Imported from {fileName}
                {sheetNote}: {summary}.
              </p>
            ) : (
              <p>
                {fileName}
                {sheetNote}: {summary}
                {preview.alreadyListed ? `, ${preview.alreadyListed} already in the log` : ""}.
              </p>
            )}
            {preview.unknownSuppliers.length > 0 && (
              <p role="note" className="rounded bg-amber-50 p-2 text-amber-900">
                Not on the Suppliers tab, so left out:{" "}
                {preview.unknownSuppliers.map((u) => `${u.name} (${u.rows})`).join(", ")}.
              </p>
            )}
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 text-xs">
              {(Object.keys(COLUMN_LABEL) as ReceiptColumnKind[]).map((k) => (
                <div key={k} className="contents">
                  <dt className="text-stone-500">{COLUMN_LABEL[k]}</dt>
                  <dd>{preview.columns[k] ?? "not found"}</dd>
                </div>
              ))}
            </dl>
            {n > 0 && (
              <div className="max-h-80 overflow-auto">
                <table className="w-full text-left text-xs" data-testid="receipt-import-preview">
                  <thead>
                    <tr className="text-stone-500">
                      <th className="py-1 pr-2">{rowWord}</th>
                      <th className="py-1 pr-2">Received</th>
                      <th className="py-1 pr-2">Supplier and PO</th>
                      <th className="py-1 pr-2">Item</th>
                      <th className="py-1 pr-2">Against promise</th>
                      <th className="py-1">Qty (rejected)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {preview.changes.map((c) => (
                      <tr key={c.line} className="align-top">
                        <td className="py-1 pr-2">{c.line}</td>
                        <td className="py-1 pr-2 whitespace-nowrap">{c.receivedOn}</td>
                        <td className="py-1 pr-2">
                          {c.supplierName}
                          {c.poRef && <span className="text-stone-500"> {c.poRef}</span>}
                        </td>
                        <td className="py-1 pr-2">{c.item}</td>
                        <td className="py-1 pr-2">{against(c.daysLate)}</td>
                        <td className="py-1">
                          {c.quantity}
                          {c.rejectedQty > 0 &&
                            ` (${c.rejectedQty}${c.ncrRef ? `, ${c.ncrRef}` : ""})`}
                          {c.rejectedFrom === "accepted" && (
                            <span className="text-stone-500"> from accepted</span>
                          )}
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
    </Card>
  );
}
