// Import an audit programme: a shop that keeps its internal audit schedule in a spreadsheet (or this
// programme's own CSV export) chooses the file, previews which audits would be added, with each one's
// scope, planned date, auditor and status, and applies it. A workbook is read here in the browser and
// only the chosen sheet is sent as CSV; the server reads that text (src/shared/audit-import.ts,
// services/internal-audits/audit-import.ts). The preview works on every plan; adding needs
// Level 2 + Quality.

import { type AuditColumnKind, auditRowsIn } from "@shared/audit-import";
import { gridToCsv, looksLikeWorkbook } from "@shared/controls/sheet-import";
import { AUDIT_STATUS_LABEL, type AuditStatus } from "@shared/internal-audits";
import { readXlsx } from "@shared/xlsx";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../lib/api";
import { btnCls, btnGhostCls, Card, ErrorText } from "../ui";

export interface AuditImportPreview {
  columns: Record<AuditColumnKind, string | null>;
  dates: { order: "mdy" | "dmy"; source: "chosen" | "detected" | "default"; numeric: number };
  changes: {
    line: number;
    title: string;
    titleFrom: "file" | "process" | "clauses";
    process: string;
    clauses: string[];
    plannedOn: string;
    plannedMonthOnly: boolean;
    auditor: string;
    auditorIs: "member" | "outside";
    status: AuditStatus;
    completedOn: string | null;
  }[];
  alreadyListed: number;
  issues: { line: number | null; message: string }[];
  existing: number;
  max: number;
  applied: boolean;
}

const COLUMN_LABEL: Record<AuditColumnKind, string> = {
  title: "Audit",
  process: "Process",
  clauses: "ISO 9001 clauses",
  plannedOn: "Planned",
  auditor: "Auditor",
  status: "Status (cancelled only)",
  completedOn: "Done on",
  summary: "Summary",
};

interface SheetOption {
  name: string;
  csv: string;
  rows: number;
}

export function AuditImport({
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
      api<AuditImportPreview>(`/api/orgs/${orgId}/audits/import`, {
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
  const done = preview?.changes.filter((c) => c.status === "done").length ?? 0;
  const summary = `${n} audit${n === 1 ? "" : "s"}, ${done} done`;
  const overCap = preview ? preview.existing + n > preview.max : false;
  return (
    <Card
      title="Import an audit schedule from a spreadsheet"
      actions={
        <button type="button" className={btnGhostCls} onClick={onClose}>
          Close
        </button>
      }
    >
      <div className="space-y-3 text-sm text-stone-800">
        <p>
          Choose the internal audit schedule you keep now (.xlsx) or a CSV, such as this programme's
          own export, one audit per row, or a grid with a column per month and an X in each month a
          process is audited. A workbook is read in this browser and only the sheet you pick is
          sent. Each row needs a planned date (a month alone is read as its last day), the clauses
          or the process audited, and the auditor. Clauses can be numbers, sections ("8.5"), ranges
          ("4.1-4.4") or "All". Audits already on the programme (same title and planned date) are
          left as they are. In a grid, each mark is one audit on the month's last day (a date in the
          cell is kept), and the year comes from the headings ("Jan 2026") or the title above them.
        </p>
        <p className="text-stone-600">
          An audit comes in done only with the date it was done, as the form asks; "Done" alone
          leaves it planned, and the list below says why. An auditor is linked when the name or
          email is a member of this workspace; any other name is kept as an outside auditor.
        </p>
        <input
          type="file"
          accept=".xlsx,.csv,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          aria-label="Audit schedule file"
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
                return { name: s.name, csv: text, rows: auditRowsIn(text, today) };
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
                  {s.name} ({s.rows} audit{s.rows === 1 ? "" : "s"})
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
            Adding these to the audit programme needs the Level 2 + Quality plan.{" "}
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
                {preview.alreadyListed ? `, ${preview.alreadyListed} already on the programme` : ""}
                .
              </p>
            )}
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 text-xs">
              {(Object.keys(COLUMN_LABEL) as AuditColumnKind[]).map((k) => (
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
                      <th className="py-1 pr-2">Audit</th>
                      <th className="py-1 pr-2">Scope</th>
                      <th className="py-1 pr-2">Planned</th>
                      <th className="py-1 pr-2">Auditor</th>
                      <th className="py-1">Comes in as</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {preview.changes.map((c) => (
                      <tr key={`${c.line}:${c.plannedOn}`} className="align-top">
                        <td className="py-1 pr-2">{c.line}</td>
                        <td className="py-1 pr-2">
                          {c.title}
                          {c.titleFrom !== "file" && (
                            <span className="text-stone-500"> (from the {c.titleFrom})</span>
                          )}
                        </td>
                        <td className="py-1 pr-2">
                          {[c.process, c.clauses.join(", ")].filter(Boolean).join("; ")}
                        </td>
                        <td className="py-1 pr-2">
                          {c.plannedOn}
                          {c.plannedMonthOnly && (
                            <span className="text-stone-500"> (month's last day)</span>
                          )}
                        </td>
                        <td className="py-1 pr-2">
                          {c.auditor}
                          {c.auditorIs === "outside" && (
                            <span className="text-stone-500"> (outside)</span>
                          )}
                        </td>
                        <td className="py-1">
                          {AUDIT_STATUS_LABEL[c.status]}
                          {c.completedOn && ` ${c.completedOn}`}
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
