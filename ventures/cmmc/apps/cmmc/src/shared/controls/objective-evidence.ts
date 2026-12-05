// Evidence per assessment objective. A C3PAO assessor decides MET or NOT MET for each SP 800-171A
// determination statement ("3.1.1[a]", "3.1.1[b]" ...), not for the requirement as a whole, and
// asks which artifact shows each one. A file on a requirement backs the whole requirement unless it
// is tagged to some of its objectives; a tagged file backs only those.
//
// This never changes a result or the score. It answers two questions on the requirement page:
// which files back each objective, and which objectives are marked met with nothing behind them.
//
// Pure: the Worker passes the requirement's objectives, the recorded results and its files.

import type { ObjectiveResult } from "../enums";
import type { Objective } from "./level2";

export interface TaggedFile {
  id: string;
  /** Null or empty: the file backs the whole requirement. */
  objectiveIds?: readonly string[] | null;
}

export interface ObjectiveEvidenceRow {
  objectiveId: string;
  /** Files tagged to this objective, in the order given. */
  taggedFileIds: string[];
  /** Files that back the whole requirement, and so this objective too. */
  wholeRequirementFileIds: string[];
  /** Marked met with no file tagged to it and none for the whole requirement. */
  metWithoutEvidence: boolean;
}

export interface ObjectiveEvidence {
  rows: ObjectiveEvidenceRow[];
  /** Objective ids marked met with nothing behind them, in library order. */
  metWithoutEvidence: string[];
}

export function objectiveEvidence(
  objectives: readonly Objective[],
  results: Readonly<Record<string, ObjectiveResult>> | null | undefined,
  files: readonly TaggedFile[],
): ObjectiveEvidence {
  const whole = files.filter((f) => !f.objectiveIds?.length).map((f) => f.id);
  const rows = objectives.map((o) => {
    const tagged = files.filter((f) => f.objectiveIds?.includes(o.id)).map((f) => f.id);
    return {
      objectiveId: o.id,
      taggedFileIds: tagged,
      wholeRequirementFileIds: whole,
      metWithoutEvidence: results?.[o.id] === "met" && tagged.length === 0 && whole.length === 0,
    };
  });
  return {
    rows,
    metWithoutEvidence: rows.filter((r) => r.metWithoutEvidence).map((r) => r.objectiveId),
  };
}

/**
 * Checks a tag list against the requirement's objectives and returns it in library order with
 * duplicates dropped; an empty list means "the whole requirement". Unknown ids are returned in
 * `unknown` so the caller can refuse them rather than store them silently.
 */
export function normaliseObjectiveIds(
  objectives: readonly Objective[],
  ids: readonly string[],
): { ids: string[]; unknown: string[] } {
  const wanted = new Set(ids);
  const known = new Set(objectives.map((o) => o.id));
  return {
    ids: objectives.filter((o) => wanted.has(o.id)).map((o) => o.id),
    unknown: [...wanted].filter((id) => !known.has(id)),
  };
}
