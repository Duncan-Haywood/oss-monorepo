// The register's checks, worked by hand against the free template's Check column (the same order and
// words), the save rules, the summary, the next number and the CSV.
import { describe, expect, it } from "vitest";
import {
  nextSuspectRef,
  reportBy,
  SUSPECT_CHECK,
  type SuspectFields,
  suspectCheck,
  suspectCsv,
  suspectSummary,
  validateSuspect,
} from "./suspect-parts";

const base: SuspectFields = {
  ref: "CF-001",
  awareOn: "2026-09-01",
  item: "17-4 PH bar 1 in",
  supplier: "Metals Inc",
  poRef: "PO 1042",
  lot: "H12345",
  quantity: "12 ft",
  electronic: false,
  howFound: "receiving",
  why: "Heat number on the bar does not match the mill cert",
  quarantine: "MRB cage",
  notifiedOn: null,
  gidepOn: null,
  noGidepReason: "",
  instructions: "",
  authentic: "pending",
  disposition: null,
  closedOn: null,
  notes: "",
};
const row = (p: Partial<SuspectFields>): SuspectFields => ({ ...base, ...p });

describe("reportBy", () => {
  it("is the day aware plus 60 days", () => {
    // September has 30 days: 1 Sep + 29 = 30 Sep, + 31 (October) = 31 Oct.
    expect(reportBy("2026-09-01")).toBe("2026-10-31");
    expect(reportBy("2026-12-15")).toBe("2027-02-13");
  });
});

describe("suspectCheck", () => {
  const inside = "2026-10-01";
  const after = "2026-11-01";
  it("flags an item not quarantined unless it is shown authentic", () => {
    expect(suspectCheck(row({ quarantine: "  " }), inside)).toBe("notHeld");
    expect(suspectCheck(row({ quarantine: "", authentic: "yes" }), inside)).toBe("due");
  });
  it("flags an item returned to the supplier before it was shown authentic", () => {
    expect(suspectCheck(row({ disposition: "returned" }), inside)).toBe("returned");
    expect(suspectCheck(row({ disposition: "returned", authentic: "yes" }), inside)).toBe("due");
  });
  it("is due inside the 60 days and late on the 61st", () => {
    expect(suspectCheck(row({}), "2026-10-31")).toBe("due");
    expect(suspectCheck(row({}), after)).toBe("noticeLate");
  });
  it("keeps a late notice flagged after it is sent", () => {
    expect(suspectCheck(row({ notifiedOn: "2026-11-01", gidepOn: "2026-10-02" }), after)).toBe(
      "noticeLate",
    );
  });
  it("flags a late GIDEP report unless a reason says it is not the shop's to make", () => {
    expect(suspectCheck(row({ notifiedOn: "2026-10-02" }), after)).toBe("gidepLate");
    expect(
      suspectCheck(row({ notifiedOn: "2026-10-02", noGidepReason: "Customer reports" }), after),
    ).toBe("waiting");
  });
  it("waits on instructions once reported, and is closed once closed", () => {
    const reported = row({ notifiedOn: "2026-09-10", gidepOn: "2026-09-12" });
    expect(suspectCheck(reported, inside)).toBe("waiting");
    expect(
      suspectCheck({ ...reported, disposition: "destroyed", closedOn: "2026-09-20" }, after),
    ).toBe("closed");
  });
  it("is still due with the notice sent but no GIDEP report or reason", () => {
    expect(suspectCheck(row({ notifiedOn: "2026-09-10" }), inside)).toBe("due");
  });
  it("uses the template's words", () => {
    expect(SUSPECT_CHECK.due).toBe("Notice and GIDEP report still to send");
  });
});

describe("validateSuspect", () => {
  const today = "2026-10-01";
  it("accepts a plain new row", () => {
    expect(validateSuspect(base, today)).toEqual([]);
  });
  it("needs a date aware not in the future, the item and why", () => {
    expect(validateSuspect(row({ awareOn: "2026-10-02", item: " ", why: "" }), today)).toEqual([
      "The date aware cannot be in the future.",
      "Say what the item is: a part number, or the material and size.",
      "Say why it is suspect.",
    ]);
    expect(validateSuspect(row({ awareOn: "2026-02-30" }), today)[0]).toContain("must be a date");
  });
  it("refuses report dates before the date aware or in the future", () => {
    expect(validateSuspect(row({ notifiedOn: "2026-08-31" }), today)).toEqual([
      "The notice date cannot be before the date aware.",
    ]);
    expect(validateSuspect(row({ gidepOn: "2026-10-05" }), today)).toEqual([
      "The GIDEP report date cannot be in the future.",
    ]);
  });
  it("uses an item only once shown authentic, and closes only with a disposition", () => {
    expect(validateSuspect(row({ disposition: "used" }), today)).toEqual([
      "An item can be used only once it is shown authentic.",
    ]);
    expect(validateSuspect(row({ disposition: "used", authentic: "yes" }), today)).toEqual([]);
    expect(validateSuspect(row({ closedOn: "2026-09-30" }), today)).toHaveLength(1);
    expect(
      validateSuspect(row({ closedOn: "2026-09-30", disposition: "held" }), today),
    ).toHaveLength(1);
    expect(
      validateSuspect(row({ closedOn: "2026-09-30", disposition: "destroyed" }), today),
    ).toEqual([]);
  });
});

describe("suspectSummary", () => {
  it("counts each check, the open rows, the problems and those due in the next 14 days", () => {
    const today = "2026-10-20";
    const rows = [
      row({}), // due, report by 31 Oct: within 14 days
      row({ awareOn: "2026-10-15" }), // due, report by 14 Dec
      row({ quarantine: "" }), // notHeld
      row({ notifiedOn: "2026-09-05", gidepOn: "2026-09-05" }), // waiting
      row({
        notifiedOn: "2026-09-05",
        gidepOn: "2026-09-05",
        disposition: "destroyed",
        closedOn: "2026-09-30",
      }), // closed
    ];
    const s = suspectSummary(rows, today);
    expect(s.total).toBe(5);
    expect(s.open).toBe(4);
    expect(s.byCheck).toMatchObject({ due: 2, notHeld: 1, waiting: 1, closed: 1, noticeLate: 0 });
    expect(s.problems).toBe(3);
    expect(s.dueSoon).toBe(1);
  });
});

describe("nextSuspectRef", () => {
  it("follows the highest CF number and ignores other shapes", () => {
    expect(nextSuspectRef([])).toBe("CF-001");
    expect(nextSuspectRef(["CF-002", "cf-010", "SUS-99", "CF-7"])).toBe("CF-011");
  });
});

describe("suspectCsv", () => {
  it("writes the template's columns, newest first, with Report by and Check, and guards formulas", () => {
    const csv = suspectCsv(
      [
        { ...base, id: "a" },
        { ...base, id: "b", ref: "CF-002", awareOn: "2026-09-20", item: "=HYPERLINK(1)" },
      ],
      "2026-10-01",
    );
    const lines = csv.trimEnd().split("\r\n");
    expect((lines[0] ?? "").split(",").slice(0, 3)).toEqual(["Report no.", "Date aware", "Item"]);
    expect(lines[1]?.startsWith("CF-002,2026-09-20,'=HYPERLINK(1)")).toBe(true);
    expect(lines[2] ?? "").toContain(",2026-10-31,Notice and GIDEP report still to send,");
  });
});
