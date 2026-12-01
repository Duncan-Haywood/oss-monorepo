import { describe, expect, it } from "vitest";
import {
  licenseName,
  type SubDocumentInput,
  subDocumentGaps,
  subDocumentRequestEmail,
  subDocumentStatus,
} from "./sub-documents";

const TODAY = "2026-12-01";
const doc = (o: Partial<SubDocumentInput>): SubDocumentInput => ({
  id: "d1",
  vendor: "Ace Drywall LLC",
  kind: "w9",
  label: null,
  jurisdiction: null,
  expiresOn: null,
  archived: false,
  ...o,
});
const subs = [
  { projectId: "p1", projectName: "Mesa Clinic", vendor: "Ace Drywall, Inc." },
  { projectId: "p2", projectName: "Oak Ave", vendor: "ACE DRYWALL" },
  { projectId: "p1", projectName: "Mesa Clinic", vendor: "Bay Paint" },
];

describe("subDocumentStatus", () => {
  it("a W-9 or a license without an expiry is on file", () => {
    expect(subDocumentStatus({ kind: "w9", expiresOn: null }, TODAY)).toEqual({
      status: "on_file",
      daysLeft: null,
    });
    expect(subDocumentStatus({ kind: "license", expiresOn: null }, TODAY).status).toBe("on_file");
  });
  it("a license follows the certificate rule", () => {
    expect(subDocumentStatus({ kind: "license", expiresOn: TODAY }, TODAY).status).toBe("expired");
    expect(subDocumentStatus({ kind: "license", expiresOn: "2026-12-20" }, TODAY)).toEqual({
      status: "expiring",
      daysLeft: 19,
    });
    expect(subDocumentStatus({ kind: "license", expiresOn: "2027-06-01" }, TODAY).status).toBe(
      "current",
    );
  });
});

describe("subDocumentGaps", () => {
  it("one missing-W-9 row a sub, naming every open job", () => {
    const gaps = subDocumentGaps(subs, [], TODAY);
    expect(gaps.map((g) => [g.vendor, g.kind, g.problem, g.projectNames])).toEqual([
      ["Ace Drywall, Inc.", "w9", "missing", ["Mesa Clinic", "Oak Ave"]],
      ["Bay Paint", "w9", "missing", ["Mesa Clinic"]],
    ]);
    expect(gaps[0]?.message).toContain("1099-NEC");
  });

  it("a W-9 under another spelling counts; an archived one does not", () => {
    const gaps = subDocumentGaps(
      subs,
      [doc({}), doc({ id: "d2", vendor: "Bay Paint", archived: true })],
      TODAY,
    );
    expect(gaps.map((g) => g.vendor)).toEqual(["Bay Paint"]);
  });

  it("a sub with no license is never flagged; an expired or expiring one is", () => {
    const docs = [
      doc({}),
      doc({ id: "w2", vendor: "Bay Paint" }),
      doc({
        id: "l1",
        kind: "license",
        label: "C-9 Drywall",
        jurisdiction: "CA",
        expiresOn: "2026-11-15",
      }),
      doc({ id: "l2", vendor: "Bay Paint", kind: "license", expiresOn: "2026-12-11" }),
      doc({ id: "l3", vendor: "Bay Paint", kind: "license", label: "Lead RRP" }),
    ];
    const gaps = subDocumentGaps(subs, docs, TODAY);
    expect(gaps.map((g) => [g.vendor, g.problem, g.label, g.daysLeft])).toEqual([
      ["Ace Drywall, Inc.", "expired", "C-9 Drywall (CA)", -16],
      ["Bay Paint", "expiring", "Contractor license", 10],
    ]);
    expect(gaps[1]?.message).toBe(
      "Bay Paint's Contractor license expires 2026-12-11, in 10 days (Mesa Clinic).",
    );
  });

  it("a renewed license left unarchived hides last year's copy", () => {
    const old = doc({ id: "l1", kind: "license", label: "Drywall", expiresOn: "2026-06-01" });
    const renewed = { ...old, id: "l2", label: " drywall ", expiresOn: "2027-06-01" };
    const gaps = subDocumentGaps(subs.slice(0, 1), [doc({}), old, renewed], TODAY);
    expect(gaps).toEqual([]);
    // A different state's license is a different license.
    const other = { ...old, id: "l3", jurisdiction: "NV" };
    expect(subDocumentGaps(subs.slice(0, 1), [doc({}), old, renewed, other], TODAY)).toHaveLength(
      1,
    );
  });

  it("subs off open jobs, or with a blank name, are not checked", () => {
    expect(subDocumentGaps([], [doc({})], TODAY)).toEqual([]);
    expect(subDocumentGaps([{ projectId: "p", projectName: "X", vendor: " " }], [], TODAY)).toEqual(
      [],
    );
  });
});

describe("licenseName and the request email", () => {
  it("names a license", () => {
    expect(licenseName({ label: "C-10", jurisdiction: "CA" })).toBe("C-10 (CA)");
    expect(licenseName({ label: null, jurisdiction: null })).toBe("Contractor license");
  });
  it("asks for the W-9 by a secure route and the renewed license", () => {
    const e = subDocumentRequestEmail({
      company: "Copper GC",
      vendor: "Bay Paint",
      gaps: [
        { kind: "w9", problem: "missing", label: null, expiresOn: null },
        {
          kind: "license",
          problem: "expired",
          label: "C-33 Painting (CA)",
          expiresOn: "2026-11-01",
        },
      ],
    });
    expect(e.subject).toBe("Documents needed: Bay Paint");
    expect(e.body).toContain("Form W-9");
    expect(e.body).toContain("secure");
    expect(e.body).toContain("C-33 Painting (CA) (the one we have expired 2026-11-01)");
    expect(e.body.endsWith("Copper GC")).toBe(true);
    const w9 = subDocumentRequestEmail({
      company: "Copper GC",
      vendor: "Bay Paint",
      gaps: [{ kind: "w9", problem: "missing", label: null, expiresOn: null }],
    });
    expect(w9.subject).toBe("W-9 needed: Bay Paint");
  });
});
