// Import a suspect and counterfeit parts register: the "Suspect items" sheet of the free template on
// the marketing site, this register's own CSV export, or a shop's own sheet. The person chooses the
// file, previews which items would be added with each one's number, report-by date and first check,
// and applies it. A workbook is read here in the browser and only the chosen sheet is sent as CSV; the
// server reads that text (src/shared/suspect-import.ts, services/suspect-parts/import.ts). The preview
// works on every plan; adding needs Level 2 + Quality.

import { gridToCsv, looksLikeWorkbook } from "@shared/controls/sheet-csv";
import { type SuspectColumnKind, suspectRowsIn } from "@shared/suspect-import";
import {
  HOW_FOUND_LABEL,
  type HowFound,
  SUSPECT_CHECK,
  SUSPECT_DISPOSITION_LABEL,
  SUSPECT_PROBLEMS,
  type SuspectCheck,
  type SuspectDisposition,
} from "@shared/suspect-parts";
import { readXlsx } from "@shared/xlsx";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../lib/api";
import { btnCls, btnGhostCls, Card, ErrorText } from "../ui";

export interface SuspectImportPreview {
  columns: Record<SuspectColumnKind, string | null>;
  dates: { order: "mdy" | "dmy"; source: "chosen" | "detected" | "default"; numeric: number };
  changes: {
    line: number;
    ref: string;
    refFrom: "file" | "numbered";
    awareOn: string;
    item: string;
    howFound: HowFound;
    howFoundFrom: "file" | "default";
    disposition: SuspectDisposition | null;
    reportBy: string;
    check: SuspectCheck;
  }[];
  alreadyListed: number;
  issues: { line: number | null; message: string }[];
  existing: number;
  max: number;
  applied: boolean;
}

const COLUMN_LABEL: Record<SuspectColumnKind, string> = {
  ref: "Report no.",
  awareOn: "Date aware",
  item: "Item",
  supplier: "Supplier",
  poRef: "PO",
  lot: "Lot / heat / date code",
  quantity: "Quantity",
  electronic: "Electronic part?",
  howFound: "How found",
  why: "Why suspect",
  quarantine: "Quarantined where",
  notifiedOn: "Notified on",
  gidepOn: "GIDEP report on",
  noGidepReason: "No GIDEP report because",
  instructions: "Instructions from",
  authentic: "Shown authentic?",
  disposition: "Disposition",
  closedOn: "Closed on",
  notes: "Notes",
};

interface SheetOption {
  name: string;
  csv: string;
  rows: number;
}

export function SuspectImport({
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
      api<SuspectImportPreview>(`/api/orgs/${orgId}/suspect-parts/import`, {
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
  const problems = preview?.changes.filter((c) => SUSPECT_PROBLEMS.includes(c.check)).length ?? 0;
  const summary = `${n} item${n === 1 ? "" : "s"}, ${problems} needing action`;
  const overCap = preview ? preview.existing + n > preview.max : false;
  return (
    <Card
      title="Import a suspect parts register"
      actions={
        <button type="button" className={btnGhostCls} onClick={onClose}>
          Close
        </button>
      }
    >
      <div className="space-y-3 text-sm text-stone-800">
        <p>
          Choose the free counterfeit parts register workbook (.xlsx; its Suspect items sheet is
          picked), this register's own CSV, or your own sheet. A workbook is read in this browser
          and only the sheet you pick is sent. Each row needs the date aware, the item and why it is
          suspect. Your report numbers are kept; rows without one are numbered CF-001 on. Numbers
          already in this register are left as they are.
        </p>
        <p className="text-stone-600">
          A notice, GIDEP or closing date comes in only when it is a real date between the date
          aware and today, so a step nobody can vouch for shows as still to do. Report by and Check
          are worked out here, not read from the file.
        </p>
        <input
          type="file"
          accept=".xlsx,.csv,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          aria-label="Suspect parts register file"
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
                return { name: s.name, csv: text, rows: suspectRowsIn(text, today) };
              });
              let best = options.findIndex((o) => o.name === "Suspect items" && o.rows > 0);
              if (best < 0) {
                best = 0;
                options.forEach((o, i) => {
                  if (o.rows > (options[best]?.rows ?? 0)) best = i;
                });
              }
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
                  {s.name} ({s.rows} item{s.rows === 1 ? "" : "s"})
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
            Adding these to the register needs the Level 2 + Quality plan.{" "}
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
                {preview.alreadyListed ? `, ${preview.alreadyListed} already in the register` : ""}.
              </p>
            )}
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 text-xs">
              {(Object.keys(COLUMN_LABEL) as SuspectColumnKind[]).map((k) => (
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
                      <th className="py-1 pr-2">{rowWord}</th>
                      <th className="py-1 pr-2">Report</th>
                      <th className="py-1 pr-2">Aware</th>
                      <th className="py-1 pr-2">Item</th>
                      <th className="py-1 pr-2">How found</th>
                      <th className="py-1 pr-2">Report by</th>
                      <th className="py-1">Check</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {preview.changes.map((c) => (
                      <tr key={c.line} className="align-top">
                        <td className="py-1 pr-2">{c.line}</td>
                        <td className="py-1 pr-2">
                          {c.ref}
                          {c.refFrom === "numbered" && (
                            <span className="text-stone-500"> (numbered)</span>
                          )}
                        </td>
                        <td className="py-1 pr-2">{c.awareOn}</td>
                        <td className="py-1 pr-2">{c.item}</td>
                        <td className="py-1 pr-2">
                          {HOW_FOUND_LABEL[c.howFound]}
                          {c.howFoundFrom === "default" && (
                            <span className="text-stone-500"> (not given)</span>
                          )}
                        </td>
                        <td className="py-1 pr-2">{c.reportBy}</td>
                        <td
                          className={
                            SUSPECT_PROBLEMS.includes(c.check) ? "py-1 text-red-700" : "py-1"
                          }
                        >
                          {SUSPECT_CHECK[c.check]}
                          {c.disposition && c.check !== "closed"
                            ? ` (${SUSPECT_DISPOSITION_LABEL[c.disposition]})`
                            : ""}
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
