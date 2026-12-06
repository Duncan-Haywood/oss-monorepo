// The job history rows for punch list changes (punchItemEvents and punchItemsAddedEvent in
// ./job-history.ts) and the sentences they read as.
import { describe, expect, it } from "vitest";
import {
  describeJobEvent,
  type PunchItemHistoryFacts,
  punchItemEvents,
  punchItemsAddedEvent,
} from "./job-history";

const item = (over: Partial<PunchItemHistoryFacts> = {}): PunchItemHistoryFacts => ({
  number: 4,
  description: "Missing cover plate",
  location: "Room 104",
  source: "gc",
  listedOn: "2026-11-20",
  dueOn: "2026-11-27",
  completedOn: null,
  completedBy: null,
  acceptedOn: null,
  acceptedBy: null,
  disputeNote: null,
  ...over,
});

const texts = (before: PunchItemHistoryFacts | null, after: PunchItemHistoryFacts | null) =>
  punchItemEvents(before, after).map((e) => describeJobEvent(e.action, e.data));

describe("punchItemEvents", () => {
  it("a new item names its number, where and what; a delete names what went", () => {
    expect(texts(null, item())).toEqual(["Punch item P-004 added (Room 104): Missing cover plate"]);
    expect(texts(null, item({ location: "  " }))).toEqual([
      "Punch item P-004 added: Missing cover plate",
    ]);
    expect(texts(item(), null)).toEqual(["Punch item P-004 deleted: Missing cover plate"]);
    expect(punchItemEvents(null, null)).toEqual([]);
  });

  it("an unchanged save writes nothing", () => {
    expect(punchItemEvents(item(), item())).toEqual([]);
    const done = item({ completedOn: "2026-11-25", completedBy: "Luis" });
    expect(punchItemEvents(done, { ...done })).toEqual([]);
  });

  it("fixed, the GC's acceptance and taking each off get rows of their own", () => {
    const fixed = item({ completedOn: "2026-11-25", completedBy: "Luis" });
    expect(texts(item(), fixed)).toEqual(["Punch item P-004: marked fixed on 2026-11-25, by Luis"]);
    expect(texts(fixed, item({ completedOn: "2026-11-26", completedBy: "Luis" }))).toEqual([
      "Punch item P-004: marked fixed on 2026-11-26, by Luis (was 2026-11-25)",
    ]);
    expect(texts(fixed, item())).toEqual(["Punch item P-004: fixed date 2026-11-25 taken off"]);
    const accepted = { ...fixed, acceptedOn: "2026-11-28", acceptedBy: "Dana Ortiz" };
    expect(texts(fixed, accepted)).toEqual([
      "Punch item P-004: accepted by the GC on 2026-11-28, by Dana Ortiz",
    ]);
    expect(texts(accepted, fixed)).toEqual([
      "Punch item P-004: acceptance dated 2026-11-28 taken off",
    ]);
  });

  it("fixed and accepted in one save reads as two rows, in that order", () => {
    expect(
      texts(item(), item({ completedOn: "2026-11-25", acceptedOn: "2026-11-25" })).length,
    ).toBe(2);
    expect(
      punchItemEvents(item(), item({ completedOn: "2026-11-25", acceptedOn: "2026-11-25" })).map(
        (e) => e.action,
      ),
    ).toEqual(["punch_item_fixed", "punch_item_accepted"]);
  });

  it("a not-ours dispute and its settling keep the note", () => {
    const disputed = item({ disputeNote: "Painter's damage" });
    expect(texts(item(), disputed)).toEqual([
      "Punch item P-004: marked not ours: Painter's damage",
    ]);
    expect(texts(disputed, item())).toEqual([
      "Punch item P-004: back on our list (was not ours: Painter's damage)",
    ]);
    expect(texts(disputed, item({ disputeNote: "Painter's damage, see photo" }))).toEqual([
      "Punch item P-004 changed: the not-ours note",
    ]);
  });

  it("an edit names the fields, and the due date with its old and new day", () => {
    expect(texts(item(), item({ dueOn: "2026-12-02", location: "Room 105" }))).toEqual([
      "Punch item P-004 changed: location, due date moved from 2026-11-27 to 2026-12-02",
    ]);
    expect(texts(item({ dueOn: null }), item())).toEqual([
      "Punch item P-004 changed: due date set to 2026-11-27",
    ]);
    expect(texts(item(), item({ dueOn: null }))).toEqual([
      "Punch item P-004 changed: due date 2026-11-27 cleared",
    ]);
    const fixed = item({ completedOn: "2026-11-25", completedBy: "Luis" });
    expect(texts(fixed, { ...fixed, completedBy: "Luis Vega" })).toEqual([
      "Punch item P-004 changed: who fixed it",
    ]);
  });
});

describe("punchItemsAddedEvent", () => {
  it("one row for a pasted list, with its count and number range", () => {
    const e = punchItemsAddedEvent([7, 5, 6]);
    expect(e && describeJobEvent(e.action, e.data)).toBe(
      "Punch list: 3 items added at once (P-005 to P-007)",
    );
    expect(punchItemsAddedEvent([])).toBeNull();
  });
});
