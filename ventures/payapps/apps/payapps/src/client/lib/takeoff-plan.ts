// Re-runs a takeoff plan kept on an estimate (the residential takeoff's plan JSON) in this browser:
// the copied takeoff modules (src/client/vendor/takeoff/, loaded only when asked) make the same
// material list CSV the takeoff page and CLI export, and the estimate import reads it as it reads
// that file when it is chosen by hand. So "Re-run" and choosing the exported CSV give the same lines.
import {
  type EstimateImportOptions,
  type EstimateImportResult,
  readEstimatePaste,
} from "@shared/estimate-import";

/** The largest plan an estimate keeps (the server refuses more): a whole house is ~20 to 60 KB. */
export const MAX_TAKEOFF_PLAN_BYTES = 512 * 1024;

export interface PlanRerun {
  result: EstimateImportResult;
  /** The takeoff's own notes on the list (an outline roof it could not frame, and so on). */
  notes: string[];
}

export async function linesFromTakeoffPlan(
  plan: string,
  options: EstimateImportOptions,
): Promise<PlanRerun> {
  let list: Awaited<typeof import("../vendor/takeoff/planlist.mjs")>;
  try {
    list = await import("../vendor/takeoff/planlist.mjs");
  } catch {
    return {
      result: {
        ok: false,
        error: "The takeoff could not be loaded. Reload the page and try again.",
      },
      notes: [],
    };
  }
  const m = list.materialListFromPlan(plan);
  if (!m.ok)
    return {
      result: {
        ok: false,
        error: `The takeoff refused the kept plan: ${m.errors.slice(0, 5).join(" ")}`,
      },
      notes: [],
    };
  return { result: readEstimatePaste(m.csv, options), notes: m.notes };
}

/** Checks a plan file before it is kept: JSON, an object with a walls list, within the size. */
export function planProblem(text: string): string | null {
  if (new TextEncoder().encode(text).length > MAX_TAKEOFF_PLAN_BYTES)
    return "This plan is over 512 KB. Check it is the plan file the takeoff page saves (Save plan file).";
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return "This is not a plan JSON file. Save it from the takeoff page (Save plan file) and choose that.";
  }
  if (
    !v ||
    typeof v !== "object" ||
    Array.isArray(v) ||
    !Array.isArray((v as { walls?: unknown }).walls)
  )
    return 'This JSON has no "walls" list, so it is not a takeoff plan.';
  return null;
}
