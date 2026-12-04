// The first article log's rules, worked by hand: which FAI is current for a revision, the order of the
// checks, the save rules, the per-part table, the summary and the CSV.
import { describe, expect, it } from "vitest";
import {
  type FaiFields,
  type FaiLike,
  faiCheck,
  faiChecks,
  faiCsv,
  faiParts,
  faiSummary,
  nextFaiRef,
  partKey,
  validateFai,
} from "./first-articles";

const TODAY = "2026-12-02";

const fai = (p: Partial<FaiFields> = {}): FaiFields => ({
  ref: "FAI-001",
  partNumber: "1042-A",
  partName: "Bracket",
  revision: "C",
  serial: "SN 001",
  customer: "Prime Co",
  jobRef: "PO 7731",
  kind: "full",
  reason: "new_part",
  basedOn: "",
  startedOn: "2026-11-01",
  completedOn: "2026-11-03",
  characteristics: 42,
  rejectedCount: 0,
  result: "accepted",
  ncrRef: "",
  approval: "not_required",
  approvedOn: null,
  inspector: "Dana",
  notes: "",
  ...p,
});

describe("partKey", () => {
  it("groups part numbers and revisions ignoring case and spacing", () => {
    expect(partKey(" 1042-a ", "c")).toBe(partKey("1042-A", "C"));
    expect(partKey("1042-A", "C")).not.toBe(partKey("1042-A", "D"));
    // The separator cannot be typed, so "AB"+"C" is not "A"+"BC".
    expect(partKey("AB", "C")).not.toBe(partKey("A", "BC"));
  });
});

describe("faiCheck", () => {
  it("takes the first check that applies", () => {
    const base = fai();
    expect(faiCheck(base, false)).toBe("current");
    expect(faiCheck(base, true)).toBe("superseded");
    expect(faiCheck({ ...base, result: "rejected" }, false)).toBe("noNcr");
    expect(faiCheck({ ...base, result: "rejected", ncrRef: "NCR-012" }, false)).toBe("rerunDue");
    // A rejected FAI that was rerun is answered by the rerun.
    expect(faiCheck({ ...base, result: "rejected" }, true)).toBe("superseded");
    expect(faiCheck({ ...base, approval: "rejected" }, false)).toBe("customerRejected");
    expect(faiCheck({ ...base, kind: "partial" }, false)).toBe("noBasis");
    expect(faiCheck({ ...base, kind: "partial", basedOn: "FAI-001" }, false)).toBe("current");
    expect(faiCheck({ ...base, result: "open" }, false)).toBe("open");
    expect(faiCheck({ ...base, approval: "pending" }, false)).toBe("awaiting");
  });
});

describe("faiChecks", () => {
  it("makes the newest FAI of each part and revision the one that counts", () => {
    const rows = [
      fai({ ref: "FAI-001", result: "rejected", ncrRef: "NCR-1" }),
      fai({ ref: "FAI-002", startedOn: "2026-11-10", completedOn: "2026-11-11", reason: "rerun" }),
      fai({ ref: "FAI-003", revision: "D", reason: "design", result: "open", completedOn: null }),
      // Same day as FAI-002: the higher report number is the later one.
      fai({ ref: "FAI-010", startedOn: "2026-11-10", completedOn: "2026-11-11", partNumber: "77" }),
      fai({ ref: "FAI-009", startedOn: "2026-11-10", completedOn: "2026-11-11", partNumber: "77" }),
    ];
    expect(faiChecks(rows)).toEqual(["superseded", "current", "open", "current", "superseded"]);
  });
});

describe("validateFai", () => {
  it("accepts a complete row", () => {
    expect(validateFai(fai(), TODAY)).toEqual([]);
    expect(validateFai(fai({ result: "open", completedOn: null }), TODAY)).toEqual([]);
  });

  it("needs the part, the revision and a start date not in the future", () => {
    expect(validateFai(fai({ partNumber: " " }), TODAY)).toHaveLength(1);
    expect(validateFai(fai({ revision: "" }), TODAY)[0]).toContain("revision");
    expect(validateFai(fai({ startedOn: "2026-13-01" }), TODAY)[0]).toContain("must be a date");
    expect(
      validateFai(fai({ startedOn: "2026-12-03", completedOn: null, result: "open" }), TODAY),
    ).toEqual(["The start date cannot be in the future."]);
  });

  it("ties the completion date to the result", () => {
    expect(validateFai(fai({ result: "open" }), TODAY)[0]).toContain("Pick the result");
    expect(validateFai(fai({ completedOn: null }), TODAY)).toEqual([
      "Give the date the result was recorded.",
    ]);
    expect(validateFai(fai({ completedOn: "2026-10-30" }), TODAY)).toEqual([
      "The completion date cannot be before the start date.",
    ]);
  });

  it("checks the characteristic counts", () => {
    expect(validateFai(fai({ characteristics: 0 }), TODAY)).toHaveLength(1);
    expect(validateFai(fai({ characteristics: 2.5 }), TODAY)).toHaveLength(1);
    expect(validateFai(fai({ characteristics: null }), TODAY)).toEqual([]);
    expect(
      validateFai(fai({ result: "rejected", characteristics: 3, rejectedCount: 4 }), TODAY),
    ).toEqual(["More characteristics rejected than on the report."]);
    expect(validateFai(fai({ rejectedCount: 1 }), TODAY)[0]).toContain("is not accepted");
    expect(validateFai(fai({ result: "rejected", rejectedCount: 1 }), TODAY)).toEqual([]);
  });

  it("refuses a partial first article of a new part", () => {
    expect(validateFai(fai({ kind: "partial", basedOn: "FAI-001" }), TODAY)[0]).toContain(
      "record a full FAI",
    );
    expect(validateFai(fai({ kind: "partial", reason: "tooling" }), TODAY)).toEqual([]);
  });

  it("ties the customer's answer to a result and a date", () => {
    expect(validateFai(fai({ approval: "approved" }), TODAY)).toEqual([
      "Give the date of the customer's answer.",
    ]);
    expect(validateFai(fai({ approval: "approved", approvedOn: "2026-11-05" }), TODAY)).toEqual([]);
    expect(validateFai(fai({ approvedOn: "2026-11-05" }), TODAY)).toHaveLength(1);
    expect(
      validateFai(
        fai({ result: "open", completedOn: null, approval: "approved", approvedOn: "2026-11-05" }),
        TODAY,
      ),
    ).toEqual(["Record the result before the customer's answer."]);
    expect(
      validateFai(
        fai({
          result: "rejected",
          rejectedCount: 1,
          approval: "approved",
          approvedOn: "2026-11-05",
        }),
        TODAY,
      ),
    ).toHaveLength(1);
  });
});

describe("faiParts and faiSummary", () => {
  const rows = [
    fai({ ref: "FAI-001", result: "rejected", rejectedCount: 2, ncrRef: "NCR-1" }),
    fai({ ref: "FAI-002", startedOn: "2026-11-10", completedOn: "2026-11-11", reason: "rerun" }),
    fai({
      ref: "FAI-003",
      partNumber: "2200",
      revision: "A",
      characteristics: 10,
      result: "rejected",
      rejectedCount: 1,
    }),
    fai({ ref: "FAI-004", partNumber: "3300", revision: "B", result: "open", completedOn: null }),
    fai({ ref: "FAI-005", partNumber: "4400", revision: "NC", characteristics: null }),
  ];

  it("lists one line per revision, problems first", () => {
    const parts = faiParts(rows);
    expect(parts.map((p) => [p.partNumber, p.revision, p.latestRef, p.check, p.count])).toEqual([
      ["2200", "A", "FAI-003", "noNcr", 1],
      ["3300", "B", "FAI-004", "open", 1],
      ["1042-A", "C", "FAI-002", "current", 2],
      ["4400", "NC", "FAI-005", "current", 1],
    ]);
  });

  it("counts the log", () => {
    const s = faiSummary(rows);
    expect(s).toMatchObject({ total: 5, parts: 4, current: 2, problems: 1 });
    expect(s.byCheck.superseded).toBe(1);
    // Closed: FAI-001, 002, 003, 005. Accepted and not a rerun: 005 only (002 is a rerun).
    expect(s.firstPassPercent).toBe(25);
    // 42 + 42 + 10 on counted reports; FAI-004 is open, FAI-005 not counted.
    expect(s.characteristics).toBe(94);
    expect(s.rejectedCharacteristics).toBe(3);
    expect(faiSummary([]).firstPassPercent).toBeNull();
  });
});

describe("nextFaiRef", () => {
  it("numbers after the highest in the FAI-nnn shape", () => {
    expect(nextFaiRef([])).toBe("FAI-001");
    expect(nextFaiRef(["FAI-009", "fai-012", "Q-99", "FAI-x"])).toBe("FAI-013");
  });
});

describe("faiCsv", () => {
  it("writes the log newest first with the checks, guarding formula cells", () => {
    const rows: FaiLike[] = [
      { ...fai({ ref: "FAI-001" }), id: "a" },
      { ...fai({ ref: "FAI-002", startedOn: "2026-11-20", notes: "=HYPERLINK(1)" }), id: "b" },
    ];
    const lines = faiCsv(rows).split("\r\n");
    expect(lines[0]).toContain("FAI report no.,Part number,Part name,Revision");
    expect(lines[1]).toMatch(/^FAI-002,/);
    expect(lines[1]).toContain("Current for this revision");
    expect(lines[1]).toContain("'=HYPERLINK(1)");
    expect(lines[2]).toContain("Superseded by a later FAI of this revision");
  });
});
