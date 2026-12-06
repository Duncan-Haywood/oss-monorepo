// Clocked cycle times back into a saved routing. The time clock (op-time.ts) tells the estimator
// what each operation of a won job really ran at, and "Use clocked cycle times" carries that onto the
// next quote of the same part. A routing is how the shop starts every *other* part of the family, so
// a routing whose cycle times were guesses kept starting new quotes from the same guesses. This
// proposes, per operation of a routing the line was built from, the job's clocked cycle time in place
// of the routing's, and applies only what the estimator accepts.
//
// Matching: a line's operations may differ from the routing's (an operation added, one removed, two
// routings appended). So each routing operation is matched, in order, to the next line operation on
// the same machine with the same label (labels compared trimmed, case and runs of spaces ignored),
// never to one before the previous match. An operation with no match, or whose match has no clocked
// figure, keeps the routing's cycle time and says why. Setup minutes are never changed: one job's
// clock cannot split a long setup from slow cycles (op-time.ts, `clockedCycle`).
//
// Pure, no I/O, so the worker and the page agree and the tests can work it by hand.
import { CLOCKED_GAP_TEXT, type ClockedCycle } from "./op-time";
import type { RoutingOperation } from "./routings";

/** Why a routing operation gets no clocked figure from this job. */
export type RoutingClockedSkip = "no-match" | "no-clocked" | "same";

export interface RoutingClockedRow {
  /** 1-based operation in the routing (Op 10 is 1). */
  op: number;
  label: string;
  machineId: string;
  /** The routing's cycle time today. */
  routingCycle: number | null;
  /** The line operation it matched (1-based), or null. */
  lineOp: number | null;
  /** The clocked cycle time to save, or null when this operation keeps its own. */
  clockedCycle: number | null;
  /** Why there is no change, or null when there is one. */
  skip: RoutingClockedSkip | null;
  /** The words the page shows for a skip (the clocked gap's own words for "no-clocked"). */
  reason: string | null;
}

export interface RoutingClockedProposal {
  rows: RoutingClockedRow[];
  /** Rows with a new cycle time. */
  changes: number;
}

const labelKey = (s: string) => s.trim().replace(/\s+/g, " ").toUpperCase();

/**
 * What saving this job's clocked cycle times into a routing would change. `lineOps` and `cycles`
 * are the won line's operations and their clocked figures (op-time.ts `clockedCycle`), in the same
 * order; a missing cycle counts as not clocked.
 */
export function routingClockedProposal(
  routingOps: ReadonlyArray<Pick<RoutingOperation, "machineId" | "label" | "cycleMinutesPerPart">>,
  lineOps: ReadonlyArray<Pick<RoutingOperation, "machineId" | "label">>,
  cycles: ReadonlyArray<ClockedCycle | null>,
): RoutingClockedProposal {
  let next = 0;
  let changes = 0;
  const rows = routingOps.map((r, i): RoutingClockedRow => {
    const base = {
      op: i + 1,
      label: r.label,
      machineId: r.machineId,
      routingCycle: r.cycleMinutesPerPart,
    };
    let j = -1;
    for (let k = next; k < lineOps.length; k++) {
      const l = lineOps[k];
      if (l && l.machineId === r.machineId && labelKey(l.label) === labelKey(r.label)) {
        j = k;
        break;
      }
    }
    if (j < 0)
      return {
        ...base,
        lineOp: null,
        clockedCycle: null,
        skip: "no-match",
        reason: "not on this job (no operation on the same machine with the same label)",
      };
    next = j + 1;
    const c = cycles[j] ?? null;
    if (!c || c.cycleMinutesPerPart === null)
      return {
        ...base,
        lineOp: j + 1,
        clockedCycle: null,
        skip: "no-clocked",
        reason: c ? CLOCKED_GAP_TEXT[c.gap] : CLOCKED_GAP_TEXT["not-clocked"],
      };
    if (c.cycleMinutesPerPart === r.cycleMinutesPerPart)
      return {
        ...base,
        lineOp: j + 1,
        clockedCycle: null,
        skip: "same",
        reason: "the routing already has the clocked figure",
      };
    changes++;
    return {
      ...base,
      lineOp: j + 1,
      clockedCycle: c.cycleMinutesPerPart,
      skip: null,
      reason: null,
    };
  });
  return { rows, changes };
}

/**
 * The routing's operations with each proposed cycle time saved; everything else (machine, label,
 * setup, order) as it was. A copy: the caller's operations are never changed.
 */
export function withRoutingClocked(
  routingOps: ReadonlyArray<RoutingOperation>,
  proposal: RoutingClockedProposal,
): RoutingOperation[] {
  return routingOps.map((o, i) => {
    const row = proposal.rows[i];
    const cycle = row && row.clockedCycle !== null ? row.clockedCycle : o.cycleMinutesPerPart;
    return {
      machineId: o.machineId,
      label: o.label,
      setupMinutes: o.setupMinutes,
      cycleMinutesPerPart: cycle,
    };
  });
}

/** One routing a won line was built from, with what this job's clock would change in it. */
export interface RoutingClockedItem {
  lineId: string;
  partNumber: string;
  routingId: string;
  routingName: string;
  /** The routing's updatedAt, sent back with the save so a routing edited since is refused. */
  routingUpdatedAt: string;
  rows: RoutingClockedRow[];
  changes: number;
}

/** GET /quotes/:id/job/routing-clocked. Empty for a quote that is not won. */
export interface RoutingClockedDto {
  items: RoutingClockedItem[];
}
