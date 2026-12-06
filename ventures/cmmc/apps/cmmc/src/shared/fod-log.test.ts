// The FOD log's checks in order, the save rules, the per-area summary, the next number and the CSV.
import { describe, expect, it } from "vitest";
import {
  areaKey,
  FOD_CHECK,
  FOD_STALE_DAYS,
  type FodFields,
  fodCheck,
  fodCsv,
  fodSummary,
  nextFodRef,
  validateFod,
} from "./fod-log";

const base: FodFields = {
  ref: "FOD-001",
  on: "2026-11-20",
  kind: "walk",
  area: "Cell 3",
  by: "J. Ortiz",
  result: "clear",
  what: "",
  partRef: "",
  productAffected: false,
  action: "",
  ncrRef: "",
  resolvedOn: null,
  notes: "",
};
const row = (p: Partial<FodFields>): FodFields => ({ ...base, ...p });
const TODAY = "2026-12-05";

describe("fodCheck", () => {
  it("is clear for a clear check, whatever else is filled", () => {
    expect(fodCheck(row({}))).toBe("clear");
    expect(fodCheck(row({ action: "Swept" }))).toBe("clear");
  });

  it("puts a missing item first, until it is found", () => {
    const lost = row({ kind: "lost_item", result: "missing", what: "5/32 hex key" });
    expect(fodCheck(lost)).toBe("missing");
    // Even with no action and an affected part, missing is the first thing to say.
    expect(fodCheck({ ...lost, productAffected: true })).toBe("missing");
    expect(fodCheck({ ...lost, resolvedOn: "2026-11-21", action: "Found in the crib" })).toBe(
      "closed",
    );
  });

  it("asks for an NCR when a find reached a part, before anything else", () => {
    const find = row({ result: "found", what: "Chips in a bore", productAffected: true });
    expect(fodCheck(find)).toBe("noNcr");
    expect(fodCheck({ ...find, resolvedOn: "2026-11-21", action: "Flushed" })).toBe("noNcr");
    expect(fodCheck({ ...find, ncrRef: "NCR-0042" })).toBe("noAction");
    expect(fodCheck({ ...find, ncrRef: "NCR-0042", action: "Flushed" })).toBe("open");
    expect(
      fodCheck({ ...find, ncrRef: "NCR-0042", action: "Flushed", resolvedOn: "2026-11-21" }),
    ).toBe("closed");
  });

  it("treats a blank action or NCR as missing", () => {
    const find = row({ result: "found", what: "Rag", action: "   " });
    expect(fodCheck(find)).toBe("noAction");
    expect(fodCheck({ ...find, productAffected: true, ncrRef: " " })).toBe("noNcr");
  });

  it("has a text for every check", () => {
    expect(Object.keys(FOD_CHECK)).toEqual([
      "missing",
      "noNcr",
      "noAction",
      "open",
      "clear",
      "closed",
    ]);
  });
});

describe("validateFod", () => {
  it("accepts a clear walk and a full find", () => {
    expect(validateFod(row({}), TODAY)).toEqual([]);
    expect(
      validateFod(
        row({ result: "found", what: "Rag", productAffected: true, resolvedOn: "2026-11-20" }),
        TODAY,
      ),
    ).toEqual([]);
  });

  it("refuses a bad or future date and a blank area", () => {
    expect(validateFod(row({ on: "2026-02-30" }), TODAY)[0]).toContain("must be a date");
    expect(validateFod(row({ on: "2026-12-06" }), TODAY)[0]).toContain("future");
    expect(validateFod(row({ area: " " }), TODAY)[0]).toContain("area");
  });

  it("refuses a clear lost item, a clear find in a part, and a clear check that reached a part", () => {
    expect(validateFod(row({ kind: "lost_item" }), TODAY)[0]).toContain("never clear");
    expect(validateFod(row({ kind: "product_find" }), TODAY)[0]).toContain("never clear");
    expect(validateFod(row({ productAffected: true }), TODAY)[0]).toContain("cannot have reached");
  });

  it("asks what was found or what is missing", () => {
    expect(validateFod(row({ result: "found" }), TODAY)).toEqual(["Say what was found."]);
    expect(validateFod(row({ result: "missing" }), TODAY)).toEqual(["Say what is missing."]);
  });

  it("refuses a closing date that is bad, in the future or before the check", () => {
    const find = row({ result: "found", what: "Rag" });
    expect(validateFod({ ...find, resolvedOn: "soon" }, TODAY)[0]).toContain("must be a date");
    expect(validateFod({ ...find, resolvedOn: "2026-12-06" }, TODAY)[0]).toContain("future");
    expect(validateFod({ ...find, resolvedOn: "2026-11-19" }, TODAY)[0]).toContain("before");
    expect(validateFod({ ...find, resolvedOn: "2026-11-20" }, TODAY)).toEqual([]);
  });
});

describe("fodSummary", () => {
  it("counts recent checks, finds and problems, and lists areas oldest check first", () => {
    const rows = [
      row({ ref: "FOD-001", on: "2026-12-04", area: "Cell 3" }),
      row({ ref: "FOD-002", on: "2026-10-01", area: "cell  3 " }),
      row({ ref: "FOD-003", on: "2026-10-20", area: "Deburr bench" }),
      row({
        ref: "FOD-004",
        on: "2026-11-30",
        area: "Assembly",
        kind: "lost_item",
        result: "missing",
        what: "Torque bit",
      }),
      row({
        ref: "FOD-005",
        on: "2026-06-01",
        area: "Assembly",
        result: "found",
        what: "Safety wire clipping",
        productAffected: true,
        ncrRef: "NCR-0007",
        action: "Removed, re-inspected",
        resolvedOn: "2026-06-02",
      }),
      // More than 365 days ago: in the total, not in the twelve-month counts.
      row({
        ref: "FOD-006",
        on: "2025-11-01",
        area: "Assembly",
        result: "found",
        what: "Rag",
        action: "Removed",
        resolvedOn: "2025-11-01",
      }),
    ];
    const s = fodSummary(rows, TODAY);
    expect(s.total).toBe(6);
    expect(s.open).toBe(1);
    expect(s.problems).toBe(1);
    expect(s.byCheck.missing).toBe(1);
    expect(s.byCheck.closed).toBe(2);
    expect(s.byCheck.clear).toBe(3);
    // 2026-11-05 onwards: FOD-001 and FOD-004.
    expect(s.last30).toBe(2);
    expect(s.finds365).toBe(2);
    expect(s.affected365).toBe(1);
    expect(s.areas.map((a) => a.area)).toEqual(["Deburr bench", "Assembly", "cell 3"]);
    const cell = s.areas.find((a) => a.area === "cell 3");
    // The spelling first written (the oldest row) is kept; both rows are counted.
    expect(cell).toMatchObject({
      lastOn: "2026-12-04",
      daysSince: 1,
      checks: 2,
      finds: 0,
      stale: false,
    });
    const deburr = s.areas[0];
    expect(deburr).toMatchObject({ lastOn: "2026-10-20", daysSince: 46, stale: true });
    const assembly = s.areas.find((a) => a.area === "Assembly");
    expect(assembly).toMatchObject({ checks: 2, finds: 2, daysSince: 5 });
  });

  it("flags an area only past the stale days", () => {
    const at = (n: number) =>
      fodSummary([row({ on: "2026-11-01" })], TODAY.replace("05", String(n).padStart(2, "0")))
        .areas[0];
    // 2026-11-01 + 30 = 2026-12-01: 30 days is not over the line, 31 is.
    expect(FOD_STALE_DAYS).toBe(30);
    expect(at(1)?.stale).toBe(false);
    expect(at(2)?.stale).toBe(true);
  });

  it("is empty for no rows", () => {
    const s = fodSummary([], TODAY);
    expect(s).toMatchObject({ total: 0, open: 0, problems: 0, last30: 0, areas: [] });
  });
});

describe("areaKey and nextFodRef", () => {
  it("matches areas ignoring case and spacing", () => {
    expect(areaKey("  Cell   3 ")).toBe(areaKey("cell 3"));
  });

  it("numbers after the highest FOD-nnn", () => {
    expect(nextFodRef([])).toBe("FOD-001");
    expect(nextFodRef(["FOD-009", "fod-012", "Walk 40"])).toBe("FOD-013");
    expect(nextFodRef(["FOD-999"])).toBe("FOD-1000");
  });
});

describe("fodCsv", () => {
  it("writes the log newest first with the check, and guards formula cells", () => {
    const csv = fodCsv([
      { ...row({ ref: "FOD-001", on: "2026-11-01" }), id: "a" },
      {
        ...row({
          ref: "FOD-002",
          on: "2026-11-02",
          result: "found",
          what: '=HYPERLINK("x")',
          productAffected: true,
          notes: "line one, two",
        }),
        id: "b",
      },
    ]);
    const lines = csv.trimEnd().split("\r\n");
    expect(lines[0]).toBe(
      "No.,Date,Kind,Area,By,Result,Found or missing,Part or job,Reached a part?,Action,NCR,Closed on,Check,Notes",
    );
    expect(lines[1]).toContain("FOD-002,2026-11-02,FOD walk or sweep,Cell 3");
    expect(lines[1]).toContain(`"'=HYPERLINK(""x"")"`);
    expect(lines[1]).toContain(",Yes,");
    expect(lines[1]).toContain("Reached a part: log an NCR");
    expect(lines[1]).toContain('"line one, two"');
    expect(lines[2]).toContain("FOD-001,2026-11-01");
    expect(lines[2]).toContain(",Clear,");
  });
  it("writes an unknown kind or result as stored, not an Object.prototype member", () => {
    const csv = fodCsv([
      {
        ...row({ ref: "FOD-003", on: "2026-11-03" }),
        kind: "constructor",
        result: "toString",
        id: "c",
      } as never,
    ]);
    const line = csv.trimEnd().split("\r\n")[1];
    expect(line).toContain("FOD-003,2026-11-03,constructor,");
    expect(line).toContain(",toString,");
    expect(line).not.toContain("function");
  });
});
