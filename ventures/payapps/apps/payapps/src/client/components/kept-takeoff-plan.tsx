// The takeoff plan kept on an estimate (GET/PUT/DELETE .../estimates/:id/takeoff-plan): the
// residential takeoff's plan JSON the bid was made from. Kept once, it re-runs here in the browser
// (src/client/lib/takeoff-plan.ts) when the plans change, so "Compare a revised takeoff" needs no
// exported file: edit the plan, keep the new one, re-run. The server stores the text and never runs it.
import type { EstimateTakeoffPlanDto } from "@shared/api/types";
import type { EstimateImportOptions, EstimateImportResult } from "@shared/estimate-import";
import { useEffect, useState } from "react";
import { api, errorMessage } from "../lib/api";
import { linesFromTakeoffPlan, planProblem } from "../lib/takeoff-plan";

const when = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });

export function KeptTakeoffPlan(props: {
  /** orgPath(orgId, `/estimates/${id}/takeoff-plan`) */
  path: string;
  options: EstimateImportOptions;
  /** The re-run's lines (or why it failed) and the takeoff's own notes on the list. */
  onRead: (r: EstimateImportResult, notes: string[]) => void;
}) {
  const { path, options, onRead } = props;
  const [kept, setKept] = useState<EstimateTakeoffPlanDto | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    api<EstimateTakeoffPlanDto | null>(path)
      .then((p) => live && setKept(p ?? null))
      .catch((e) => {
        if (!live) return;
        setKept(null);
        setError(errorMessage(e));
      });
    return () => {
      live = false;
    };
  }, [path]);

  const keep = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    const text = await file.text();
    const problem = planProblem(text);
    if (problem) return setError(problem);
    setBusy(true);
    try {
      setKept(
        await api<EstimateTakeoffPlanDto>(path, {
          method: "PUT",
          body: { fileName: file.name.slice(0, 200) || "plan.json", plan: text },
        }),
      );
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const drop = async () => {
    setError(null);
    setBusy(true);
    try {
      await api(path, { method: "DELETE" });
      setKept(null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const rerun = async () => {
    if (!kept) return;
    setError(null);
    setBusy(true);
    try {
      const { result, notes } = await linesFromTakeoffPlan(kept.plan, options);
      onRead(result, notes);
    } finally {
      setBusy(false);
    }
  };

  if (kept === undefined) return <p className="text-xs text-slate-500">Looking for a kept plan…</p>;
  return (
    <div className="space-y-1 rounded bg-slate-50 p-2 text-sm">
      {kept ? (
        <>
          <p>
            Takeoff plan kept on this estimate: <strong>{kept.fileName}</strong>, saved{" "}
            {when(kept.updatedAt)}.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn" disabled={busy} onClick={() => void rerun()}>
              Re-run the takeoff from the kept plan
            </button>
            <label className="text-xs">
              <span className="text-slate-500">Replace it with a revised plan: </span>
              <input
                type="file"
                aria-label="Revised takeoff plan"
                accept=".json,application/json"
                disabled={busy}
                onChange={(e) => void keep(e.target.files?.[0])}
              />
            </label>
            <button
              type="button"
              className="text-xs text-slate-500 underline"
              disabled={busy}
              onClick={() => void drop()}
            >
              Remove the kept plan
            </button>
          </div>
        </>
      ) : (
        <label className="block text-xs">
          <span className="text-slate-600">
            Keep the takeoff plan on this estimate (the plan file the residential takeoff saves) and
            the revised takeoff re-runs here, with no CSV to export:{" "}
          </span>
          <input
            type="file"
            aria-label="Takeoff plan to keep"
            accept=".json,application/json"
            disabled={busy}
            onChange={(e) => void keep(e.target.files?.[0])}
          />
        </label>
      )}
      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  );
}
