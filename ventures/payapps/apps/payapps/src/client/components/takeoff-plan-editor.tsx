// Edits the takeoff plan kept on an estimate here, in the suite: the walls' lengths, their windows
// and doors, walls added or removed, stud spacing and length (src/client/lib/plan-edit.ts), or the
// plan's JSON itself for anything else. "Save and re-run" checks the edited plan by running the
// takeoff on it in this browser, keeps it only when the takeoff accepts it, and puts the re-run into
// the comparison, with the edits listed in words for the change order. Loaded only when opened
// (kept-takeoff-plan.tsx), so the takeoff modules stay out of the estimates page until then.
import type { EstimateImportOptions, EstimateImportResult } from "@shared/estimate-import";
import { useState } from "react";
import {
  applyPlanForm,
  type FormOpening,
  type FormWall,
  newOpening,
  type PlanForm,
  planForm,
} from "../lib/plan-edit";
import { linesFromTakeoffPlan, planProblem } from "../lib/takeoff-plan";

export interface PlanEditorProps {
  plan: string;
  options: EstimateImportOptions;
  /** Keeps the edited plan on the estimate (PUT); throws with the server's message. */
  save: (plan: string) => Promise<void>;
  /** The re-run's lines, the takeoff's notes and the edits in words. */
  onRead: (r: EstimateImportResult, notes: string[], changes: string[]) => void;
  onClose: () => void;
}

const cell = "input w-24 px-1 py-0.5 text-xs";

export default function TakeoffPlanEditor(props: PlanEditorProps) {
  const start = planForm(props.plan);
  const [form, setForm] = useState<PlanForm | null>(start.ok ? start.form : null);
  const [raw, setRaw] = useState<string | null>(start.ok ? null : props.plan);
  const [errors, setErrors] = useState<string[]>(start.ok ? [] : [start.error]);
  const [busy, setBusy] = useState(false);

  const setWall = (i: number, w: Partial<FormWall>) =>
    setForm((f) => f && { ...f, walls: f.walls.map((x, j) => (j === i ? { ...x, ...w } : x)) });
  const setOpening = (i: number, k: number, o: Partial<FormOpening>) =>
    setForm(
      (f) =>
        f && {
          ...f,
          walls: f.walls.map((x, j) =>
            j === i
              ? { ...x, openings: x.openings.map((y, m) => (m === k ? { ...y, ...o } : y)) }
              : x,
          ),
        },
    );

  const saveAndRerun = async () => {
    setErrors([]);
    let text: string;
    let changes: string[];
    if (raw !== null) {
      const problem = planProblem(raw);
      if (problem) return setErrors([problem]);
      text = raw;
      changes = ["Plan JSON edited"];
    } else if (form) {
      const r = applyPlanForm(props.plan, form);
      if (!r.ok) return setErrors(r.errors);
      if (!r.changes.length) return setErrors(["Nothing was changed."]);
      text = r.text;
      changes = r.changes;
    } else return;
    setBusy(true);
    try {
      const { result, notes } = await linesFromTakeoffPlan(text, props.options);
      // the takeoff checks what the form cannot (an opening past its wall's end): keep only a plan it runs
      if (!result.ok) return setErrors([result.error]);
      await props.save(text);
      props.onRead(result, notes, changes);
      props.onClose();
    } catch (e) {
      setErrors([e instanceof Error ? e.message : String(e)]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="space-y-2 rounded border border-slate-200 bg-white p-2 text-xs"
      data-testid="plan-editor"
    >
      <p className="text-slate-600">
        Edit the plan here for a change order: wall lengths, windows and doors, walls added or
        removed. Lengths take feet and inches (12' 6") or inches. Everything else in the plan (roof,
        floor, siding, prices) is kept as it was.
      </p>
      {raw === null && form ? (
        <>
          <div className="flex flex-wrap gap-3">
            <label>
              <span className="text-slate-500">Stud spacing </span>
              <input
                className={cell}
                value={form.studSpacing}
                onChange={(e) => setForm({ ...form, studSpacing: e.target.value })}
              />
            </label>
            <label>
              <span className="text-slate-500">Stud length </span>
              <input
                className={cell}
                value={form.studLength}
                onChange={(e) => setForm({ ...form, studLength: e.target.value })}
              />
            </label>
          </div>
          {form.walls.map((w, i) => (
            <fieldset key={w.src ?? `new-${i}`} className="rounded border border-slate-100 p-1">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  className={cell}
                  aria-label={`Wall ${i + 1} name`}
                  value={w.id}
                  onChange={(e) => setWall(i, { id: e.target.value })}
                />
                <label>
                  <span className="text-slate-500">length </span>
                  <input
                    className={cell}
                    aria-label={`${w.id || `Wall ${i + 1}`} length`}
                    value={w.length}
                    onChange={(e) => setWall(i, { length: e.target.value })}
                  />
                </label>
                <button
                  type="button"
                  className="underline"
                  onClick={() => setWall(i, { openings: [...w.openings, newOpening("window")] })}
                >
                  Add a window
                </button>
                <button
                  type="button"
                  className="underline"
                  onClick={() => setWall(i, { openings: [...w.openings, newOpening("door")] })}
                >
                  Add a door
                </button>
                <button
                  type="button"
                  className="text-red-700 underline"
                  onClick={() => setForm({ ...form, walls: form.walls.filter((_, j) => j !== i) })}
                >
                  Remove wall
                </button>
              </div>
              {w.openings.length > 0 && (
                <table className="mt-1">
                  <thead>
                    <tr className="text-left text-slate-500">
                      <th>Opening</th>
                      <th>From wall start</th>
                      <th>Width</th>
                      <th>Height</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {w.openings.map((o, k) => {
                      const name = `${w.id} ${o.kind} ${o.label || k + 1}`;
                      return (
                        <tr key={o.src ?? `new-${k}`}>
                          <td>
                            {o.kind} {o.label && `"${o.label}"`}
                          </td>
                          {(["offset", "width", "height"] as const).map((f) => (
                            <td key={f}>
                              <input
                                className={cell}
                                aria-label={`${name} ${f}`}
                                value={o[f]}
                                onChange={(e) => setOpening(i, k, { [f]: e.target.value })}
                              />
                            </td>
                          ))}
                          <td>
                            <button
                              type="button"
                              className="text-red-700 underline"
                              aria-label={`Remove ${name}`}
                              onClick={() =>
                                setWall(i, { openings: w.openings.filter((_, m) => m !== k) })
                              }
                            >
                              Remove
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </fieldset>
          ))}
          <div className="flex gap-3">
            <button
              type="button"
              className="underline"
              onClick={() =>
                setForm({
                  ...form,
                  walls: [
                    ...form.walls,
                    { id: `Wall ${form.walls.length + 1}`, length: "", openings: [] },
                  ],
                })
              }
            >
              Add a wall
            </button>
            <button type="button" className="underline" onClick={() => setRaw(props.plan)}>
              Edit the plan JSON instead
            </button>
          </div>
        </>
      ) : (
        <textarea
          className="input h-48 w-full font-mono text-xs"
          aria-label="Plan JSON"
          value={raw ?? ""}
          onChange={(e) => setRaw(e.target.value)}
        />
      )}
      {errors.length > 0 && (
        <ul className="text-red-700">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      <div className="flex gap-3">
        <button type="button" className="btn" disabled={busy} onClick={() => void saveAndRerun()}>
          Save the edited plan and re-run
        </button>
        <button type="button" className="text-slate-500 underline" onClick={props.onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}
