// Several parts on one first article sheet (shared/fai-parts.ts, fai-results judgeParts): each
// part judged on its own, the row's verdict over all of them, the per-part counts and the CSV.

import { describe, expect, it } from "vitest";
import { draftCharacteristics, form3Csv } from "./fai-characteristics";
import { partCount, partLabel, partNcr, partResult, summariseParts } from "./fai-parts";
import { buildRows, judgeParts, MAX_PARTS, summarise } from "./fai-results";
import { faiSaveSchema } from "./fai-results-schema";

const dim = { lower: 3.245, upper: 3.255, unit: "in", record: "value" as const };
const gauge = { lower: null, upper: null, unit: null, record: "accept/reject" as const };
const three = ["001", "002", "003"];

describe("parts on a sheet", () => {
  it("counts one part unless two or more are listed, and labels them", () => {
    expect(partCount(undefined)).toBe(1);
    expect(partCount([])).toBe(1);
    expect(partCount(["SN-7"])).toBe(1);
    expect(partCount(three)).toBe(3);
    expect(partLabel(three, 1)).toBe("S/N 002");
    expect(partLabel(["", "B"], 0)).toBe("part 1");
    expect(partResult({ result: "a", more: ["b"] }, 0)).toBe("a");
    expect(partResult({ result: "a", more: ["b"] }, 1)).toBe("b");
    expect(partResult({ result: "a" }, 2)).toBe("");
  });

  it("is judge() itself with one part", () => {
    expect(judgeParts(dim, { result: "3.256" }, ["SN-7"])).toEqual({
      verdict: "reject",
      reason: "3.256 is over the upper limit 3.255 in; enter a nonconformance number",
    });
  });

  it("accepts a row only when every part is in its limits", () => {
    const j = judgeParts(dim, { result: "3.250", more: ["3.251", "3.249"] }, three);
    expect(j).toEqual({ verdict: "accept", reason: null, perPart: ["accept", "accept", "accept"] });
  });

  it("rejects when any part is out, naming the part, and asks for one NCR", () => {
    const j = judgeParts(dim, { result: "3.250", more: ["3.2561", "3.244"] }, three);
    expect(j.verdict).toBe("reject");
    expect(j.perPart).toEqual(["accept", "reject", "reject"]);
    expect(j.reason).toBe(
      "S/N 002: 3.2561 is over the upper limit 3.255 in; S/N 003: 3.244 is under the lower limit 3.245 in; enter a nonconformance number",
    );
    const withNcr = judgeParts(dim, { result: "3.250", more: ["3.2561"], ncr: "NCR-12" }, three);
    expect(withNcr.verdict).toBe("reject");
    expect(withNcr.reason).toBe("S/N 002: 3.2561 is over the upper limit 3.255 in");
  });

  it("a reject wins over a part still open", () => {
    const j = judgeParts(dim, { result: "3.300" }, three);
    expect(j.verdict).toBe("reject");
    expect(j.perPart).toEqual(["reject", "open", "open"]);
  });

  it("stays open while a part has no result, and says which", () => {
    const j = judgeParts(dim, { result: "3.250", more: ["", "x"] }, three);
    expect(j.verdict).toBe("open");
    expect(j.reason).toBe(
      "S/N 003: not read as a number: write the reading, e.g. 1.2502; no result yet for S/N 002",
    );
  });

  it("judges a checked row in words per part, and n/a covers every part", () => {
    expect(judgeParts(gauge, { result: "ok", more: ["pass", "go"] }, three).verdict).toBe("accept");
    expect(judgeParts(gauge, { result: "ok", more: ["fail", "go"] }, three).perPart).toEqual([
      "accept",
      "reject",
      "accept",
    ]);
    expect(judgeParts(dim, { notApplicable: true }, three)).toEqual({
      verdict: "n/a",
      reason: "marked not a characteristic",
    });
    expect(judgeParts(dim, { result: "accept", more: ["3.25", "3.25"] }, three).reason).toBe(
      "accepted by the inspector; the limits were not checked",
    );
  });

  it("counts each part's rows, leaving n/a rows out", () => {
    const rows = [
      { verdict: "accept", perPart: ["accept", "accept"] },
      { verdict: "reject", perPart: ["accept", "reject"] },
      { verdict: "open", perPart: ["open", "accept"] },
      { verdict: "n/a" },
    ];
    expect(summariseParts(rows, ["A", "B"])).toEqual([
      { label: "S/N A", accepted: 2, rejected: 0, open: 1 },
      { label: "S/N B", accepted: 2, rejected: 1, open: 0 },
    ]);
    expect(summariseParts(rows, ["A"])).toEqual([]);
  });

  it("limits the parts and their results in the save schema", () => {
    const ok = faiSaveSchema.safeParse({
      entries: { "1": { result: "1", more: ["2", "3"] } },
      added: [],
      parts: three,
    });
    expect(ok.success).toBe(true);
    const many = faiSaveSchema.safeParse({
      entries: {},
      added: [],
      parts: Array(MAX_PARTS + 1).fill("x"),
    });
    expect(many.success).toBe(false);
    const more = faiSaveSchema.safeParse({
      entries: { "1": { more: Array(MAX_PARTS).fill("1") } },
      added: [],
    });
    expect(more.success).toBe(false);
  });

  it("writes a Results column per part in the CSV, and each part's counts", () => {
    const draft = draftCharacteristics("3.250 ±.005\n4X Ø.201 +.003/-.000 THRU");
    const rows = buildRows(
      draft.characteristics,
      [],
      { "1": { result: "3.250", more: ["3.251", "3.260"], ncr: "NCR-4" } },
      three,
    );
    const csv = form3Csv(draft, { fileName: "a.pdf" }, rows, summarise(rows), {}, three).split(
      "\r\n",
    );
    expect(csv).toContain("Parts,S/N 001; S/N 002; S/N 003");
    expect(csv).toContain('"Results, S/N 003","0 accepted, 1 rejected, 4 open"');
    const head = csv.find((r) => r.startsWith("Char. No."));
    expect(head).toContain(
      "Requirement,Results (S/N 001),Results (S/N 002),Results (S/N 003),Designed / Qualified Tooling",
    );
    const one = csv.find((r) => r.startsWith("1,"));
    // The row's NCR covers the one rejecting part; the accepted parts' columns stay blank.
    expect(head).toContain(
      "Designed / Qualified Tooling,Nonconformance Number (S/N 001),Nonconformance Number (S/N 002),Nonconformance Number (S/N 003),Type",
    );
    expect(one).toContain(",3.250,3.251,3.260,,,,NCR-4,");
    expect(one).toContain("reject,S/N 003: 3.26 is over the upper limit 3.255 in");
  });
});

describe("a nonconformance number per part", () => {
  it("takes a part's own number, else the row's", () => {
    expect(partNcr({ ncr: "NCR-1", partNcr: ["", "NCR-2"] }, 0)).toBe("NCR-1");
    expect(partNcr({ ncr: "NCR-1", partNcr: ["", "NCR-2"] }, 1)).toBe("NCR-2");
    expect(partNcr({ partNcr: [" NCR-3 "] }, 0)).toBe("NCR-3");
    expect(partNcr({ partNcr: ["NCR-3"] }, 2)).toBe("");
    expect(partNcr(undefined, 0)).toBe("");
  });

  it("asks only for the rejecting parts still without one", () => {
    const entry = { result: "3.250", more: ["3.2561", "3.244"], partNcr: ["", "NCR-7"] };
    const j = judgeParts(dim, entry, three);
    expect(j.verdict).toBe("reject");
    expect(j.reason).toBe(
      "S/N 002: 3.2561 is over the upper limit 3.255 in; S/N 003: 3.244 is under the lower limit 3.245 in; enter a nonconformance number for S/N 003",
    );
    const both = judgeParts(dim, { ...entry, partNcr: ["", "NCR-7", "NCR-8"] }, three);
    expect(both.reason).toBe(
      "S/N 002: 3.2561 is over the upper limit 3.255 in; S/N 003: 3.244 is under the lower limit 3.245 in",
    );
    // A number on an accepted part does not cover a rejecting one.
    const wrong = judgeParts(dim, { ...entry, partNcr: ["NCR-9", "", ""] }, three);
    expect(wrong.reason?.endsWith("; enter a nonconformance number")).toBe(true);
  });

  it("counts a row as without a number until every rejecting part has one", () => {
    const draft = draftCharacteristics("3.250 ±.005\n4X Ø.201 +.003/-.000 THRU");
    const rowsFor = (e: object) => buildRows(draft.characteristics, [], { "1": e }, three);
    const base = { result: "3.250", more: ["3.2561", "3.244"] };
    expect(summarise(rowsFor({ ...base, partNcr: ["", "NCR-7"] })).rejectsWithoutNcr).toBe(1);
    expect(summarise(rowsFor({ ...base, partNcr: ["", "NCR-7", "NCR-8"] })).rejectsWithoutNcr).toBe(
      0,
    );
    expect(summarise(rowsFor({ ...base, ncr: "NCR-1" })).rejectsWithoutNcr).toBe(0);
  });

  it("writes each part's own number in its column", () => {
    const draft = draftCharacteristics("3.250 ±.005\n4X Ø.201 +.003/-.000 THRU");
    const rows = buildRows(
      draft.characteristics,
      [],
      {
        "1": {
          result: "3.250",
          more: ["3.2561", "3.244"],
          ncr: "NCR-1",
          partNcr: ["", "", "NCR-8"],
        },
      },
      three,
    );
    const csv = form3Csv(draft, { fileName: "a.pdf" }, rows, summarise(rows), {}, three).split(
      "\r\n",
    );
    const one = csv.find((r) => r.startsWith("1,"));
    expect(one).toContain(",3.250,3.2561,3.244,,,NCR-1,NCR-8,");
  });

  it("limits the per-part numbers in the save schema", () => {
    const ok = faiSaveSchema.safeParse({
      entries: { "1": { partNcr: ["", "NCR-2"] } },
      added: [],
      parts: three,
    });
    expect(ok.success).toBe(true);
    const many = faiSaveSchema.safeParse({
      entries: { "1": { partNcr: Array(MAX_PARTS + 1).fill("n") } },
      added: [],
    });
    expect(many.success).toBe(false);
  });
});
