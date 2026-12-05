// The free management review template the marketing site serves (apps/cmmc-site/src/management-review.mjs)
// lists the same inputs and decisions as the app's management review, in the same order and words, so a
// shop moving from the spreadsheet to the workspace finds the same headings. Its hints may drop the
// app-only sentence (objectives kept on the tab fill themselves in) but otherwise read the same.
import { describe, expect, it } from "vitest";
// @ts-expect-error: the site is plain ESM with no type declarations
import * as tpl from "../../../cmmc-site/src/management-review.mjs";
import {
  MAX_REVIEW_ACTIONS,
  REVIEW_INPUTS,
  REVIEW_INTERVAL_MONTHS,
  REVIEW_OUTPUTS,
} from "../../src/shared/management-review";

type Row = { key: string; clause: string; label: string; hint?: string };

describe("management review template", () => {
  it("has the app's inputs, in order, with the same clause and label", () => {
    const rows = tpl.INPUTS as Row[];
    expect(rows.map(({ key, clause, label }) => ({ key, clause, label }))).toEqual(
      REVIEW_INPUTS.map(({ key, clause, label }) => ({ key, clause, label })),
    );
    rows.forEach((r, i) => {
      expect(REVIEW_INPUTS[i]?.hint.startsWith(r.hint ?? "")).toBe(true);
    });
  });

  it("has the app's decisions, in order", () => {
    const rows = tpl.OUTPUTS as Row[];
    expect(rows.map(({ key, clause, label }) => ({ key, clause, label }))).toEqual(
      REVIEW_OUTPUTS.map(({ key, clause, label }) => ({ key, clause, label })),
    );
  });

  it("uses the app's interval and action limit", () => {
    expect(tpl.INTERVAL_MONTHS).toBe(REVIEW_INTERVAL_MONTHS);
    expect(tpl.ACTION_ROWS).toBe(MAX_REVIEW_ACTIONS);
  });
});
