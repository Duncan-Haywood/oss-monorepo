// The job history rows for close-out document changes (closeoutEvents in ./job-history.ts) and the
// sentences they read as: sent, accepted and by whom, not required and why, and the rest as one row.
import { describe, expect, it } from "vitest";
import { type CloseoutHistoryFacts, closeoutEvents, describeJobEvent } from "./job-history";

const doc = (over: Partial<CloseoutHistoryFacts> = {}): CloseoutHistoryFacts => ({
  kind: "warranty",
  title: "One-year warranty letter",
  requiredBy: "Subcontract Exhibit D",
  dueOn: null,
  sentOn: null,
  acceptedOn: null,
  acceptedBy: null,
  waivedNote: null,
  note: null,
  ...over,
});

const texts = (before: CloseoutHistoryFacts | null, after: CloseoutHistoryFacts | null) =>
  closeoutEvents(before, after).map((e) => describeJobEvent(e.action, e.data));

describe("closeoutEvents", () => {
  it("a new document: added, with the due date and anything already entered", () => {
    expect(texts(null, doc())).toEqual([
      "Close-out, One-year warranty letter: added to the checklist",
    ]);
    expect(
      texts(
        null,
        doc({ dueOn: "2026-12-15", sentOn: "2026-12-01", waivedNote: "  Owner waived it  " }),
      ),
    ).toEqual([
      "Close-out, One-year warranty letter: added to the checklist, due 2026-12-15",
      "Close-out, One-year warranty letter: sent to the GC on 2026-12-01",
      "Close-out, One-year warranty letter: marked not required: Owner waived it",
    ]);
  });

  it("sent, re-dated and cleared each get their own row with the dates as entered", () => {
    const sent = doc({ sentOn: "2026-12-01" });
    expect(texts(doc(), sent)).toEqual([
      "Close-out, One-year warranty letter: sent to the GC on 2026-12-01",
    ]);
    expect(texts(sent, doc({ sentOn: "2026-12-02" }))).toEqual([
      "Close-out, One-year warranty letter: sent to the GC on 2026-12-02 (was 2026-12-01)",
    ]);
    expect(texts(sent, doc())).toEqual([
      "Close-out, One-year warranty letter: sent date cleared (was 2026-12-01)",
    ]);
  });

  it("accepted names who accepted it; a new name on the same day is a row; clearing says what went", () => {
    const sent = doc({ sentOn: "2026-12-01" });
    const accepted = doc({
      sentOn: "2026-12-01",
      acceptedOn: "2026-12-04",
      acceptedBy: "Dana Ruiz",
    });
    expect(texts(sent, accepted)).toEqual([
      "Close-out, One-year warranty letter: accepted by the GC on 2026-12-04, by Dana Ruiz",
    ]);
    expect(texts(accepted, { ...accepted, acceptedBy: "Sam Ortiz" })).toEqual([
      "Close-out, One-year warranty letter: accepted by the GC on 2026-12-04, by Sam Ortiz",
    ]);
    expect(texts(accepted, sent)).toEqual([
      "Close-out, One-year warranty letter: acceptance dated 2026-12-04 taken off",
    ]);
  });

  it("an accepted document saved with only its note changed logs no new acceptance row", () => {
    // Guard from the 2026-12-01 red-team run: `acceptedOn && acceptedBy changed` read as `||`
    // logged "accepted" again on every save of an accepted document.
    const accepted = doc({
      sentOn: "2026-12-01",
      acceptedOn: "2026-12-04",
      acceptedBy: "Dana Ruiz",
    });
    expect(
      closeoutEvents(accepted, { ...accepted, note: "Original mailed 12/05" }).map((e) => e.action),
    ).toEqual(["closeout_item_changed"]);
    expect(closeoutEvents(accepted, { ...accepted })).toEqual([]);
    // A name typed with no acceptance date is not an acceptance.
    expect(closeoutEvents(doc(), doc({ acceptedBy: "Dana Ruiz" }))).toEqual([]);
  });

  it("not required and required again keep the reason; whitespace alone is no change", () => {
    const waived = doc({ waivedNote: "GC email 11/20: owner keeps its own as-builts" });
    expect(texts(doc(), waived)).toEqual([
      "Close-out, One-year warranty letter: marked not required: GC email 11/20: owner keeps its own as-builts",
    ]);
    expect(texts(waived, doc())).toEqual([
      "Close-out, One-year warranty letter: required again (was not required: GC email 11/20: owner keeps its own as-builts)",
    ]);
    expect(texts(doc({ waivedNote: null }), doc({ waivedNote: "   " }))).toEqual([]);
  });

  it("other fields are one changed row, named by the title after the change; deleted names it", () => {
    expect(
      texts(doc(), doc({ title: "Two-year warranty letter", dueOn: "2026-12-20", note: "x" })),
    ).toEqual(["Close-out, Two-year warranty letter changed: name, due date 2026-12-20, note"]);
    expect(texts(doc({ dueOn: "2026-12-20" }), doc())).toEqual([
      "Close-out, One-year warranty letter changed: due date cleared",
    ]);
    expect(texts(doc(), doc())).toEqual([]);
    expect(texts(doc(), null)).toEqual([
      "Close-out, One-year warranty letter: removed from the checklist",
    ]);
    expect(texts(null, null)).toEqual([]);
  });

  it("the standard list is one row naming what it added", () => {
    expect(
      describeJobEvent("closeout_standard_added", {
        count: 2,
        titles: ["As-built drawings (marked-up record set)", "Final inspection sign-off"],
      }),
    ).toBe(
      "Close-out: the standard list added, 2 documents (As-built drawings (marked-up record set); Final inspection sign-off)",
    );
  });
});
