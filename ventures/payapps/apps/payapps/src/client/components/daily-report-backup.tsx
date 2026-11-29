// On a change order's files: pick one of the job's daily reports and keep it with the change order
// as backup (POST .../change-orders/:coId/daily-report-backup), with the day's photos and files after
// it or the report alone. The day the extra work, the T&M crew or the conditions were written down
// is often what a GC asks for before approving a change. A copy as of now: editing the report later
// does not change the file kept here.
import type { DailyReportLogDto } from "@shared/api/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../lib/api";
import { ErrorText } from "./error";

const MAX_LISTED = 200;

/** The label in the picker: the date, then a short start of the work performed. */
export function dailyReportOption(r: {
  reportDate: string;
  workPerformed: string | null;
  delayHours: number | null;
  fileCount: number;
}): string {
  const work = (r.workPerformed ?? "").replace(/\s+/g, " ").trim();
  const short = work.length > 48 ? `${work.slice(0, 47)}…` : work;
  const extras = [
    r.delayHours ? `${r.delayHours} h lost` : "",
    r.fileCount ? `${r.fileCount} file${r.fileCount === 1 ? "" : "s"}` : "",
  ].filter(Boolean);
  return [r.reportDate, short, extras.length ? `(${extras.join(", ")})` : ""]
    .filter(Boolean)
    .join(" ");
}

export function DailyReportBackup({
  projectBase,
  base,
}: {
  /** `.../projects/:projectId` */
  projectBase: string;
  /** `.../projects/:projectId/change-orders/:coId` */
  base: string;
}) {
  const qc = useQueryClient();
  const url = `${projectBase}/daily-reports`;
  const q = useQuery({
    queryKey: ["daily-reports", url],
    queryFn: () => api<DailyReportLogDto>(url),
  });
  const [reportId, setReportId] = useState("");
  const [withFiles, setWithFiles] = useState(true);
  const [done, setDone] = useState<string | null>(null);
  const attach = useMutation({
    mutationFn: (id: string) =>
      api<{ fileName: string }>(`${base}/daily-report-backup`, {
        method: "POST",
        body: { reportId: id, withFiles },
      }),
    onSuccess: (a) => {
      setDone(`Kept ${a.fileName} with this change order.`);
      return qc.invalidateQueries({ queryKey: ["attachments", base] });
    },
  });
  const data = q.data;
  if (!data?.canEdit || data.items.length === 0) return null;
  const items = data.items.slice(0, MAX_LISTED);
  const chosen = reportId || items[0]?.id || "";
  const picked = items.find((r) => r.id === chosen);
  return (
    <form
      className="mt-2 flex flex-wrap items-end gap-2 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        setDone(null);
        if (chosen) attach.mutate(chosen);
      }}
    >
      <span className="pb-2 font-medium">Daily report backup:</span>
      <label>
        Report
        <select
          className="input block max-w-md"
          value={chosen}
          onChange={(e) => setReportId(e.target.value)}
        >
          {items.map((r) => (
            <option key={r.id} value={r.id}>
              {dailyReportOption(r)}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-1 pb-2">
        <input
          type="checkbox"
          checked={withFiles}
          disabled={!picked?.fileCount}
          onChange={(e) => setWithFiles(e.target.checked)}
        />
        with its photos and files
      </label>
      <button
        type="submit"
        className="btn-secondary"
        disabled={attach.isPending || !chosen}
        title="Prints the daily report (and its photos and files) and keeps it with this change order as backup"
      >
        Attach the daily report
      </button>
      {done && <span className="pb-2 text-green-700">{done}</span>}
      <ErrorText error={attach.error} />
    </form>
  );
}
