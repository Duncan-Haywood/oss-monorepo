// Evidence per requirement: which requirements the shop has marked implemented with nothing
// attached to show it. The ISO clause checklist has had the same check since 2026-11-25
// (`inPlaceWithoutEvidence` in ../quality/readiness.ts); this is the CMMC side of it.
//
// An assessor examines artifacts for a requirement (SP 800-171A's "examine" method) as well as
// interviewing and testing, so a requirement marked implemented with no file is the first thing
// to fix before a self-assessment score goes into SPRS or an assessment starts. This never changes
// the score: a requirement can be implemented and met with its evidence kept somewhere this
// workspace does not see. It only lists what has nothing attached here.
//
// Counted as evidence: files uploaded on the requirement or linked to it from another requirement,
// and artifacts kept on the shop's own systems with only their hash recorded. For a Level 2
// requirement, a file on a Level 1 requirement mapped to the same NIST number counts too, so a
// shop that started on Level 1 is not told to upload the same file twice.
// A service provider's customer responsibility matrix, linked as a file on the Providers tab,
// counts for each requirement it gives wholly to the provider (not a shared one, where the shop's
// own part needs its own evidence).
//
// Per assessment objective (2026-12-01): a C3PAO decides MET per SP 800-171A objective, so a
// requirement with files can still have objectives marked met with nothing behind them, when every
// file on it is tagged to other objectives. `objectivesWithoutEvidence` lists those, the same
// check the requirement page makes (`objectiveEvidence`), across the whole library. Anything not
// tagged (an untagged file or link, a kept artifact, a provider's CRM) backs every objective.
//
// Pure: the Worker passes per-requirement counts and backing and the recorded states.

import { LEVEL1_REQUIREMENTS } from "./level1";
import { LEVEL2_REQUIREMENTS } from "./level2";
import type { ControlState } from "./scoring";

export interface RequirementWithoutEvidence {
  id: string;
  /** NIST number for Level 2, the CMMC id for Level 1 (as in `ObjectiveConflict`). */
  nistId: string;
}

export interface ObjectivesWithoutEvidence extends RequirementWithoutEvidence {
  /** Objectives of this requirement marked met with no file tagged to them, in library order. */
  objectiveIds: string[];
}

/** What backs one requirement: things for the whole of it, and the objectives tagged files name. */
export interface RequirementBacking {
  /** Untagged files and links, kept artifacts and providers' CRM files. */
  whole: number;
  /** Objective ids that at least one tagged file or link names. */
  tagged: readonly string[];
}

export interface EvidenceCoverage {
  /** Requirements whose status is "implemented" (not applicable needs a reason, not a file). */
  implemented: number;
  /** Of those, how many have at least one file or kept artifact. */
  withEvidence: number;
  /** Implemented requirements with nothing attached, in library order. */
  withoutEvidence: RequirementWithoutEvidence[];
  /** Whole percent of implemented requirements with evidence; null when none is implemented. */
  percentWithEvidence: number | null;
  /**
   * Requirements (any status but not applicable) with objectives marked met and nothing behind
   * them, leaving out those already in `withoutEvidence`. Empty when no backing is passed.
   */
  objectivesWithoutEvidence: ObjectivesWithoutEvidence[];
  /** Sum of `objectiveIds` across `objectivesWithoutEvidence`. */
  objectivesMetWithoutEvidence: number;
}

/**
 * `counts` maps a requirement id (either level) to its number of files plus kept artifacts;
 * `backing`, when given, splits that into whole-requirement and per-objective backing.
 */
export function evidenceCoverage(
  level: 1 | 2,
  states: ReadonlyMap<string, ControlState>,
  counts: ReadonlyMap<string, number>,
  backing?: ReadonlyMap<string, RequirementBacking>,
): EvidenceCoverage {
  const has = (id: string) => (counts.get(id) ?? 0) > 0;
  const rows =
    level === 1
      ? LEVEL1_REQUIREMENTS.map((r) => ({
          id: r.id,
          nistId: r.id,
          objectives: r.objectives,
          also: [] as string[],
        }))
      : LEVEL2_REQUIREMENTS.map((r) => ({
          id: r.id,
          nistId: r.nistId,
          objectives: r.objectives,
          also: LEVEL1_REQUIREMENTS.filter((l1) => l1.nistIds.includes(r.nistId)).map(
            (l1) => l1.id,
          ),
        }));
  const out: EvidenceCoverage = {
    implemented: 0,
    withEvidence: 0,
    withoutEvidence: [],
    percentWithEvidence: null,
    objectivesWithoutEvidence: [],
    objectivesMetWithoutEvidence: 0,
  };
  for (const r of rows) {
    if (states.get(r.id)?.status !== "implemented") continue;
    out.implemented++;
    if (has(r.id) || r.also.some(has)) out.withEvidence++;
    else out.withoutEvidence.push({ id: r.id, nistId: r.nistId });
  }
  if (out.implemented > 0)
    out.percentWithEvidence = Math.round((100 * out.withEvidence) / out.implemented);
  if (!backing) return out;
  const listed = new Set(out.withoutEvidence.map((r) => r.id));
  for (const r of rows) {
    const state = states.get(r.id);
    if (!state || state.status === "not_applicable" || listed.has(r.id)) continue;
    const results = state.objectiveResults ?? {};
    const met = r.objectives.filter((o) => results[o.id] === "met");
    if (met.length === 0) continue;
    const ids = [r.id, ...r.also];
    // A Level 1 file mapped to the same NIST number backs a Level 2 requirement here as above.
    if (ids.some((id) => (backing.get(id)?.whole ?? 0) > 0)) continue;
    const tagged = new Set(ids.flatMap((id) => backing.get(id)?.tagged ?? []));
    const missing = met.filter((o) => !tagged.has(o.id)).map((o) => o.id);
    if (missing.length === 0) continue;
    out.objectivesWithoutEvidence.push({ id: r.id, nistId: r.nistId, objectiveIds: missing });
    out.objectivesMetWithoutEvidence += missing.length;
  }
  return out;
}
