// Subcontractors' W-9s and licenses: the open-job check (a missing W-9; an expired or expiring
// license; a renewal on file; no expiry; archived ignored; names matched loosely), the job-cost
// filter, the payment warning and the request email.
import { describe, expect, it } from "vitest";
import {
  jobSubDocumentGaps,
  type SubDocumentInput,
  subDocumentGaps,
  subDocumentGapsForVendor,
  subDocumentName,
  subDocumentRequestEmail,
  subDocumentWarningText,
} from "./sub-documents";

const TODAY = "2026-12-04";
const doc = (over: Partial<SubDocumentInput>): SubDocumentInput => ({
  id: "d1",
  vendor: "Ace Drywall",
  kind: "w9",
  label: null,
  jurisdiction: null,
  effectiveOn: null,
  expiresOn: null,
  archived: false,
  ...over,
});
const subs = [
  { projectId: "p1", projectName: "Mesa Clinic", vendor: "Ace Drywall, Inc." },
  { projectId: "p2", projectName: "Oak Ave", vendor: "ACE DRYWALL LLC" },
  { projectId: "p1", projectName: "Mesa Clinic", vendor: "Bay Paint" },
];

describe("subDocumentGaps", () => {
  it("asks every open-job sub for a W-9, once a vendor, naming its jobs", () => {
    const gaps = subDocumentGaps(subs, [], TODAY);
    expect(gaps.map((g) => [g.vendor, g.problem, g.jobs])).toEqual([
      ["Ace Drywall, Inc.", "missing", ["Mesa Clinic", "Oak Ave"]],
      ["Bay Paint", "missing", ["Mesa Clinic"]],
    ]);
    expect(gaps[0]?.message).toBe("No W-9 from Ace Drywall, Inc. on file (Mesa Clinic, Oak Ave).");
  });

  it("a W-9 under another spelling counts; an archived one does not", () => {
    const gaps = subDocumentGaps(
      subs,
      [doc({ vendor: "Ace Drywall" }), doc({ id: "d2", vendor: "Bay Paint", archived: true })],
      TODAY,
    );
    expect(gaps.map((g) => g.vendor)).toEqual(["Bay Paint"]);
  });

  it("never asks for a license nobody typed, but flags one typed that lapsed", () => {
    const w9s = [doc({ id: "a" }), doc({ id: "b", vendor: "Bay Paint" })];
    expect(subDocumentGaps(subs, w9s, TODAY)).toEqual([]);
    const lic = doc({
      id: "lic",
      kind: "contractor_license",
      label: "C-9 Drywall",
      jurisdiction: "CA",
      expiresOn: "2026-11-30",
    });
    const [g] = subDocumentGaps(subs, [...w9s, lic], TODAY);
    expect(g).toMatchObject({
      problem: "expired",
      documentId: "lic",
      name: "CA contractor's license (C-9 Drywall)",
    });
    expect(g?.message).toBe(
      "Ace Drywall, Inc.'s CA contractor's license (C-9 Drywall) expired 2026-11-30 (Mesa Clinic, Oak Ave).",
    );
  });

  it("expiring within 30 days; the day itself is expired; a renewal in force quiets it", () => {
    const w9 = doc({ id: "a" });
    const lic = (id: string, expiresOn: string, effectiveOn: string | null = null) =>
      doc({ id, kind: "contractor_license", jurisdiction: "AZ", expiresOn, effectiveOn });
    const one = [subs[0] as (typeof subs)[number]];
    expect(subDocumentGaps(one, [w9, lic("l", "2026-12-20")], TODAY)[0]).toMatchObject({
      problem: "expiring",
      daysLeft: 16,
    });
    expect(subDocumentGaps(one, [w9, lic("l", TODAY)], TODAY)[0]?.problem).toBe("expired");
    expect(subDocumentGaps(one, [w9, lic("l", "2027-02-01")], TODAY)).toEqual([]);
    // Lapsed, renewed and in force: quiet.
    expect(
      subDocumentGaps(
        one,
        [w9, lic("old", "2026-11-01"), lic("new", "2028-11-01", "2026-11-01")],
        TODAY,
      ),
    ).toEqual([]);
    // Expiring with the renewal on file starting by the expiry day: quiet.
    expect(
      subDocumentGaps(
        one,
        [w9, lic("old", "2026-12-20"), lic("new", "2028-12-20", "2026-12-20")],
        TODAY,
      ),
    ).toEqual([]);
    // Lapsed with a renewal that starts next week: still expired, and says so.
    const [late] = subDocumentGaps(
      one,
      [w9, lic("old", "2026-11-01"), lic("new", "2028-12-11", "2026-12-11")],
      TODAY,
    );
    expect(late?.problem).toBe("expired");
    expect(late?.message).toContain("The renewal on file starts 2026-12-11.");
  });

  it("licenses in two states are checked apart; one with no expiry never lapses", () => {
    const one = [subs[0] as (typeof subs)[number]];
    const gaps = subDocumentGaps(
      one,
      [
        doc({ id: "a" }),
        doc({ id: "ca", kind: "contractor_license", jurisdiction: "CA", expiresOn: "2027-06-01" }),
        doc({ id: "nv", kind: "contractor_license", jurisdiction: "NV", expiresOn: "2026-10-01" }),
        doc({ id: "biz", kind: "business_license", jurisdiction: "Phoenix", expiresOn: null }),
      ],
      TODAY,
    );
    expect(gaps.map((g) => g.documentId)).toEqual(["nv"]);
  });
});

describe("the job-cost check and warning", () => {
  it("a missing W-9 counts only once the company keeps any sub document", () => {
    expect(jobSubDocumentGaps(subs, [], "p1", TODAY)).toEqual([]);
    const gaps = jobSubDocumentGaps(
      subs,
      [doc({ vendor: "Someone Else", archived: true })],
      "p1",
      TODAY,
    );
    expect(gaps.map((g) => [g.vendor, g.jobs])).toEqual([
      ["Ace Drywall, Inc.", ["Mesa Clinic"]],
      ["Bay Paint", ["Mesa Clinic"]],
    ]);
    expect(subDocumentGapsForVendor(gaps, "ace drywall")).toHaveLength(1);
    expect(subDocumentGapsForVendor(gaps, " ")).toEqual([]);
  });

  it("warns before payment, and asks for what is missing", () => {
    const gaps = subDocumentGaps(
      [subs[0] as (typeof subs)[number]],
      [
        doc({
          id: "l",
          vendor: "Ace Drywall",
          kind: "contractor_license",
          jurisdiction: "CA",
          expiresOn: "2026-11-20",
        }),
      ],
      TODAY,
    );
    expect(subDocumentWarningText(gaps)).toBe(
      "Ace Drywall, Inc.: no W-9 on file; CA contractor's license expired 2026-11-20. Get a signed W-9 and the current license before paying them.",
    );
    expect(subDocumentWarningText(gaps.slice(0, 1))).toContain("you may have to backup withhold");
    expect(subDocumentWarningText([])).toBeNull();
  });
});

describe("subDocumentRequestEmail", () => {
  it("asks for the W-9 by a secure route and names the lapsed license", () => {
    const { subject, body } = subDocumentRequestEmail({
      company: "Copper State Electric",
      vendor: "Ace Drywall",
      gaps: [
        { kind: "w9", name: "W-9", problem: "missing", expiresOn: null },
        {
          kind: "contractor_license",
          name: "CA contractor's license",
          problem: "expired",
          expiresOn: "2026-11-20",
        },
      ],
    });
    expect(subject).toBe("W-9 and license needed: Ace Drywall");
    expect(body).toContain("secure upload or by mail");
    expect(body).toContain(
      "- A copy of your current CA contractor's license (the one we have expired 2026-11-20)",
    );
    expect(body.endsWith("Copper State Electric")).toBe(true);
  });

  it("names documents plainly", () => {
    expect(subDocumentName({ kind: "w9", label: null, jurisdiction: "CA" })).toBe("W-9");
    expect(subDocumentName({ kind: "business_license", label: null, jurisdiction: null })).toBe(
      "Business license",
    );
    expect(subDocumentName({ kind: "other", label: "EMR letter", jurisdiction: null })).toBe(
      "EMR letter",
    );
  });
});
