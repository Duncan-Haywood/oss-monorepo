// Applying a saved routing to a quote line (the quote page's "Apply routing"). Apart from
// routings.ts because it validates the result with the engine's zod schema: the Routings page, which
// imports routings.ts for its editor helpers, then does not download zod
// (docs/history/jobshop-quote-schemas-perf-2026-12-01.md).
import type { CostInputs } from "./costing";
import { costInputsSchema } from "./costing-schema";
import {
  type ApplyMode,
  type ApplyResult,
  dedupeFinishing,
  MAX_LINE_FINISHING,
  MAX_LINE_OPERATIONS,
  type RoutingFinishing,
  type RoutingOperation,
} from "./routings";

/**
 * The line's inputs with a routing applied. "replace" swaps the line's operations and finishing for
 * the routing's; "append" adds the routing's operations after the line's and adds any finishing step
 * the line does not already have. Quantities, material, blank and extras are untouched. Fails
 * (rather than truncating) when the result would pass the engine's operation or finishing limits.
 */
export function applyRouting(
  inputs: CostInputs,
  routing: { operations: readonly RoutingOperation[]; finishing: readonly RoutingFinishing[] },
  mode: ApplyMode,
): ApplyResult {
  const ops = routing.operations.map(({ machineId, label, setupMinutes, cycleMinutesPerPart }) => ({
    machineId,
    label,
    setupMinutes,
    cycleMinutesPerPart,
  }));
  const fin = routing.finishing.map(({ opId }) => ({ opId }));
  const operations = mode === "replace" ? ops : [...inputs.operations, ...ops];
  const finishing =
    mode === "replace"
      ? dedupeFinishing(fin)
      : dedupeFinishing([...inputs.finishing.map(({ opId }) => ({ opId })), ...fin]);
  const next = structuredClone({ ...inputs, operations, finishing });
  const parsed = costInputsSchema.safeParse(next);
  if (!parsed.success) {
    if (operations.length > MAX_LINE_OPERATIONS) {
      return {
        ok: false,
        message: `A line can have at most ${MAX_LINE_OPERATIONS} operations; this would make ${operations.length}`,
      };
    }
    if (finishing.length > MAX_LINE_FINISHING) {
      return {
        ok: false,
        message: `A line can have at most ${MAX_LINE_FINISHING} finishing steps; this would make ${finishing.length}`,
      };
    }
    return { ok: false, message: "The routing does not fit this line's inputs" };
  }
  return { ok: true, inputs: next };
}
