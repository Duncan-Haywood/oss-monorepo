// Import an existing corrective-action log: a shop that keeps its CARs or CAPAs in a spreadsheet (or
// this log's own CSV export) chooses the file, previews which actions would be added, with each one's
// number, owner and stage, and applies it. A workbook is read here in the browser and only the chosen
// sheet is sent as CSV; the server reads that text (src/shared/ca-import.ts,
// services/internal-audits/import.ts). The preview works on every plan; adding needs Level 2 + Quality.

import { type CaColumnKind, caRowsIn } from "@shared/ca-import";
import { gridToCsv, looksLikeWorkbook } from "@shared/controls/sheet-import";
import {
  CA_SOURCE_LABEL,
  CA_STAGE_LABEL,
  type CaSource,
  type CaStage,
} from "@shared/internal-audits";
import { readXlsx } from "@shared/xlsx";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../lib/api";
import { btnCls, btnGhostCls, Card, ErrorText } from "../ui";

export interface CaImportPreview {
  columns: Record<CaColumnKind, string | null>;
  dates: { order: "mdy" | "dmy"; source: "chosen" | "detected" | "default"; numeric: number };
  changes: {
    line: number;
    ref: string;
    refFrom: "file" | "numbered";
    raisedOn: string;
    source: CaSource;
    sourceFrom: "file" | "default";
    nonconformity: string;
    owner: string;
    stage: CaStage;
    closedOn: string | null;
  }[];
  alreadyListed: number;
  issues: { line: number | null; message: string }[];
  existing: number;
  max: number;
  applied: boolean;
}

const COLUMN_LABEL: Record<CaColumnKind, string> = {
  ref: "CAR number",
  raisedOn: "Raised on",
  source: "Source",
  clause: "ISO 9001 clause",
  nonconformity: "Nonconformity",
  containment: "Correction",
  rootCause: "Root cause",
  action: "Corrective action",
  owner: "Owner",
  dueOn: "Action due",
  completedOn: "Action done",
  verifyDueOn: "Check due",
  verifiedOn: "Checked on",
  verifiedBy: "Checked by",
  effective: "Effective",
  verificationNotes: "What was checked",
  status: "Status (not read)",
  closedOn: "Closed on",
};

interface SheetOption {
  name: string;
  csv: string;
  rows: number;
}

export function CaImport({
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
      api<CaImportPreview>(`/api/orgs/${orgId}/corrective-actions/import`, {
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
  const open = preview?.changes.filter((c) => c.stage !== "closed").length ?? 0;
  const summary = `${n} corrective action${n === 1 ? "" : "s"}, ${open} open`;
  const overCap = preview ? preview.existing + n > preview.max : false;
  return (
    <Card
      title="Import a corrective-action log from a spreadsheet"
      actions={
        <button type="button" className={btnGhostCls} onClick={onClose}>
          Close
        </button>
      }
    >
      <div className="space-y-3 text-sm text-stone-800">
        <p>
          Choose the corrective-action (CAR or CAPA) log you keep now (.xlsx) or a CSV, such as this
          log's own export. A workbook is read in this browser and only the sheet you pick is sent.
          Each row needs the date raised and the nonconformity. Your own CAR numbers are kept; rows
          without one are numbered CA-0001 on. Numbers already in this log are left as they are.
        </p>
        <p className="text-stone-600">
          An action done comes in only with its root cause, and a closing only with a date on or
          after the action was done, as the form asks. Otherwise the action comes in at the step
          before, and the list below says why. An owner is linked when the name or email is a member
          of this workspace.
        </p>
        <p className="text-stone-600">
          No log yet? The free{" "}
          <a
            className="underline"
            href="https://marisstella.app/machine-shop-guides/corrective-action-log-template.html"
            target="_blank"
            rel="noopener noreferrer"
          >
            corrective action log template
          </a>{" "}
          (Excel) has these columns and imports as it is.
        </p>
        <input
          type="file"
          accept=".xlsx,.csv,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          aria-label="Corrective-action log file"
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
                return { name: s.name, csv: text, rows: caRowsIn(text, today) };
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
                  {s.name} ({s.rows} action{s.rows === 1 ? "" : "s"})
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
            Adding these to the corrective-action log needs the Level 2 + Quality plan.{" "}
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
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 text-xs">
              {(Object.keys(COLUMN_LABEL) as CaColumnKind[]).map((k) => (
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
                      <th className="py-1 pr-2">Action</th>
                      <th className="py-1 pr-2">Raised</th>
                      <th className="py-1 pr-2">Nonconformity</th>
                      <th className="py-1 pr-2">Owner</th>
                      <th className="py-1">Comes in as</th>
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
                        <td className="py-1 pr-2">
                          {c.raisedOn}, {CA_SOURCE_LABEL[c.source]}
                          {c.sourceFrom === "default" && (
                            <span className="text-stone-500"> (not given)</span>
                          )}
                        </td>
                        <td className="py-1 pr-2">{c.nonconformity}</td>
                        <td className="py-1 pr-2">{c.owner}</td>
                        <td className="py-1">
                          {CA_STAGE_LABEL[c.stage]}
                          {c.closedOn && ` ${c.closedOn}`}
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
