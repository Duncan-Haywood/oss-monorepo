import { describe, expect, it } from "vitest";
import {
  type CompanyDocumentInput,
  documentLine,
  documentName,
  documentStatus,
  documentsNeedingRenewal,
  jobDocuments,
  payAppDocumentWarnings,
  prequalificationSummary,
  renewedDocument,
} from "./company-documents";

const doc = (over: Partial<CompanyDocumentInput>): CompanyDocumentInput => ({
  id: "d1",
  kind: "contractor_license",
  label: null,
  issuer: null,
  jurisdiction: null,
  classification: null,
  number: null,
  effectiveOn: null,
  expiresOn: null,
  archived: false,
  ...over,
});

describe("documentStatus", () => {
  it("has no status from a missing date, and counts the expiry day as expired", () => {
    expect(documentStatus(null, "2027-01-10")).toEqual({ status: "no_expiry", daysLeft: null });
    expect(documentStatus("2027-01-10", "2027-01-10")).toEqual({ status: "expired", daysLeft: 0 });
    expect(documentStatus("2027-02-09", "2027-01-10")).toEqual({
      status: "expiring",
      daysLeft: 30,
    });
    expect(documentStatus("2027-02-10", "2027-01-10")).toEqual({
      status: "current",
      daysLeft: 31,
    });
  });
});

describe("documentName", () => {
  it("adds the label and the jurisdiction", () => {
    expect(documentName(doc({ jurisdiction: "CA" }))).toBe("Contractor's license (CA)");
    expect(documentName(doc({ label: "Electrical", jurisdiction: "NV" }))).toBe(
      "Contractor's license: Electrical (NV)",
    );
    expect(documentName(doc({ kind: "other", label: "Union letter" }))).toBe("Union letter");
    expect(documentName(doc({ kind: "w9" }))).toBe("W-9");
  });
});

describe("payAppDocumentWarnings", () => {
  const docs = [
    doc({ id: "a", jurisdiction: "CA", expiresOn: "2027-03-01" }),
    doc({ id: "b", kind: "emr_letter", expiresOn: "2027-03-20" }),
    doc({ id: "c", kind: "business_license", expiresOn: "2027-05-01" }),
    doc({ id: "d", kind: "w9" }),
    doc({ id: "e", kind: "bonding_letter", expiresOn: "2027-01-01", archived: true }),
  ];
  it("warns about lapsed then expiring documents, skipping undated, far and archived ones", () => {
    const w = payAppDocumentWarnings(docs, "2027-03-01");
    expect(w.map((x) => [x.id, x.kind, x.days])).toEqual([
      ["a", "lapsed", 0],
      ["b", "expiring", 19],
    ]);
    expect(w[0]?.message).toContain("Contractor's license (CA) expired 2027-03-01");
    expect(w[1]?.message).toContain("19 days after");
  });
  it("orders expiring documents by date, whatever order they were entered in", () => {
    const w = payAppDocumentWarnings(
      [
        doc({ id: "late", expiresOn: "2027-03-25" }),
        doc({ id: "soon", expiresOn: "2027-03-05" }),
        doc({ id: "mid", expiresOn: "2027-03-15" }),
      ],
      "2027-03-01",
    );
    expect(w.map((x) => x.id)).toEqual(["soon", "mid", "late"]);
  });
  it("lists the ones to renew today, soonest first", () => {
    expect(documentsNeedingRenewal(docs, "2027-02-25").map((d) => d.id)).toEqual(["a", "b"]);
  });
});

describe("prequalificationSummary", () => {
  it("lists active documents licenses first, as typed, with an expired one marked", () => {
    const text = prequalificationSummary(
      [
        doc({ id: "w", kind: "w9", effectiveOn: "2027-01-05" }),
        doc({ id: "e", kind: "emr_letter", number: "0.82", issuer: "Acme Mutual" }),
        doc({
          id: "l",
          jurisdiction: "CA",
          classification: "C-10 Electrical",
          number: "1234567",
          issuer: "CSLB",
          expiresOn: "2027-06-30",
        }),
        doc({ id: "b", kind: "bonding_letter", number: "$2M / $5M", issuer: "Surety Co" }),
        doc({ id: "x", kind: "business_license", jurisdiction: "Reno", expiresOn: "2027-01-01" }),
        doc({ id: "z", kind: "osha_300a", archived: true }),
      ],
      "Sparks Electric",
      "2027-02-01",
    );
    expect(text).toBe(
      [
        "Sparks Electric: licenses and compliance documents (as of 2027-02-01)",
        "- Contractor's license (CA): C-10 Electrical, No. 1234567, CSLB, expires 2027-06-30",
        "- Business license (Reno): EXPIRED 2027-01-01",
        "- W-9: dated 2027-01-05",
        "- Bonding letter: capacity $2M / $5M, Surety Co",
        "- EMR letter: EMR 0.82, Acme Mutual",
      ].join("\n"),
    );
  });
  it("says when nothing is recorded, and a W-9 with no date is on file", () => {
    expect(prequalificationSummary([], "", "2027-02-01")).toBe(
      "Our company: licenses and compliance documents (as of 2027-02-01)\n(none recorded)",
    );
    expect(documentLine(doc({ kind: "w9" }), "2027-02-01")).toBe("W-9: on file");
  });
  it("never prints a number for a kind that keeps none", () => {
    expect(documentLine(doc({ kind: "w9", number: "123-45-6789" }), "2027-02-01")).toBe(
      "W-9: on file",
    );
  });
});

describe("holders (part 3)", () => {
  const held = (
    over: Partial<CompanyDocumentInput>,
    holders: { projectId: string; sentOn: string | null }[] = [],
  ) => ({ ...doc(over), holders });

  it("says nothing for a job until the company records a holder on any document", () => {
    expect(jobDocuments([held({ id: "a" }), held({ id: "b", kind: "w9" })], "p1")).toBeNull();
  });

  it("marks the documents this job's GC holds, held first, leaving archived ones out", () => {
    const out = jobDocuments(
      [
        held({ id: "lic", jurisdiction: "CA" }, [{ projectId: "p2", sentOn: null }]),
        held({ id: "w9", kind: "w9" }, [{ projectId: "p1", sentOn: "2026-06-01" }]),
        held({ id: "old", kind: "bonding_letter", archived: true }, [
          { projectId: "p1", sentOn: null },
        ]),
      ],
      "p1",
    );
    expect(out).toEqual([
      { id: "w9", name: "W-9", held: true, sentOn: "2026-06-01" },
      { id: "lic", name: "Contractor's license (CA)", held: false, sentOn: null },
    ]);
  });

  it("finds the archived document a renewal replaces: same kind and place, with holders, latest first", () => {
    const now = held({ id: "now", jurisdiction: "CA", expiresOn: "2028-06-30" });
    const all = [
      now,
      held({ id: "2026", jurisdiction: "ca ", expiresOn: "2026-06-30", archived: true }, [
        { projectId: "p1", sentOn: null },
      ]),
      held({ id: "2025", jurisdiction: "CA", expiresOn: "2025-06-30", archived: true }, [
        { projectId: "p2", sentOn: null },
      ]),
      held({ id: "nv", jurisdiction: "NV", expiresOn: "2027-06-30", archived: true }, [
        { projectId: "p3", sentOn: null },
      ]),
      held({ id: "none", jurisdiction: "CA", expiresOn: "2027-01-01", archived: true }),
    ];
    expect(renewedDocument(now, all)?.id).toBe("2026");
    expect(renewedDocument(held({ id: "tx", jurisdiction: "TX" }), all)).toBeNull();
  });
});
