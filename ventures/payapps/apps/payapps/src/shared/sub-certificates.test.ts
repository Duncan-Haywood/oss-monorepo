// Sub-subcontractor certificates: vendor names matched loosely, the open-job gap check (missing,
// expired, expiring; job-specific and blanket certificates; archived ones ignored) and the request
// email's text.
import { describe, expect, it } from "vitest";
import {
  certificateRequestEmail,
  type SubCertificateInput,
  subCertificateGaps,
  vendorKey,
} from "./sub-certificates";

const TODAY = "2026-11-30";
const cert = (over: Partial<SubCertificateInput>): SubCertificateInput => ({
  id: "c1",
  vendor: "Ace Drywall",
  kind: "general_liability",
  projectId: null,
  expiresOn: "2027-06-01",
  archived: false,
  ...over,
});
const job = (vendor: string, projectId = "p1", projectName = "Main St Clinic") => ({
  vendor,
  projectId,
  projectName,
});

describe("vendorKey", () => {
  it("ignores case, punctuation and company suffixes", () => {
    expect(vendorKey("ACE Drywall, Inc.")).toBe("ace drywall");
    expect(vendorKey("Ace Drywall LLC")).toBe("ace drywall");
    expect(vendorKey("Ace Drywall L.L.C.")).toBe("ace drywall");
    expect(vendorKey("  ace   drywall ")).toBe("ace drywall");
    expect(vendorKey("Smith & Sons Co")).toBe("smith and sons");
  });
  it("keeps a name that is only a suffix word", () => {
    expect(vendorKey("Co")).toBe("co");
    expect(vendorKey("")).toBe("");
  });
  it("tells different subs apart", () => {
    expect(vendorKey("Ace Drywall")).not.toBe(vendorKey("Ace Drywall East"));
  });
});

describe("subCertificateGaps", () => {
  it("lists both required coverages for a sub with nothing on file", () => {
    const gaps = subCertificateGaps([job("Ace Drywall")], [], TODAY);
    expect(gaps.map((g) => [g.kind, g.problem])).toEqual([
      ["general_liability", "missing"],
      ["workers_comp", "missing"],
    ]);
    expect(gaps[0]?.message).toBe(
      "No general liability certificate from Ace Drywall on file for Main St Clinic.",
    );
  });

  it("is quiet when a blanket certificate of each kind is current", () => {
    const gaps = subCertificateGaps(
      [job("Ace Drywall, Inc.")],
      [cert({}), cert({ id: "c2", kind: "workers_comp" })],
      TODAY,
    );
    expect(gaps).toEqual([]);
  });

  it("counts a job-specific certificate only for its job", () => {
    const certs = [
      cert({ projectId: "p1" }),
      cert({ id: "c2", kind: "workers_comp", projectId: "p1" }),
    ];
    const gaps = subCertificateGaps(
      [job("Ace Drywall", "p1"), job("Ace Drywall", "p2", "Elm School")],
      certs,
      TODAY,
    );
    expect(gaps.map((g) => [g.projectName, g.kind])).toEqual([
      ["Elm School", "general_liability"],
      ["Elm School", "workers_comp"],
    ]);
  });

  it("reports expired and expiring by the newest certificate, the expiry day counting as expired", () => {
    const gaps = subCertificateGaps(
      [job("Ace Drywall")],
      [
        cert({ expiresOn: "2026-01-01" }),
        cert({ id: "c-new", expiresOn: TODAY }),
        cert({ id: "c3", kind: "workers_comp", expiresOn: "2026-12-10" }),
      ],
      TODAY,
    );
    expect(gaps.map((g) => [g.kind, g.problem, g.certificateId, g.daysLeft])).toEqual([
      ["general_liability", "expired", "c-new", 0],
      ["workers_comp", "expiring", "c3", 10],
    ]);
    expect(gaps[1]?.message).toContain("in 10 days");
  });

  it("ignores archived certificates and lists one row per sub, job and coverage", () => {
    const gaps = subCertificateGaps(
      [job("Ace Drywall"), job("ace drywall")],
      [cert({ archived: true }), cert({ id: "c2", kind: "workers_comp" })],
      TODAY,
    );
    expect(gaps.map((g) => [g.kind, g.problem])).toEqual([["general_liability", "missing"]]);
  });

  it("orders missing before expired before expiring, then by vendor", () => {
    const gaps = subCertificateGaps(
      [job("Zed Electric"), job("Bay Paint")],
      [
        cert({ vendor: "Zed Electric", expiresOn: "2026-12-05" }),
        cert({ id: "c2", vendor: "Zed Electric", kind: "workers_comp", expiresOn: "2026-11-01" }),
        cert({ id: "c3", vendor: "Bay Paint", kind: "workers_comp" }),
      ],
      TODAY,
    );
    expect(gaps.map((g) => [g.vendor, g.kind, g.problem])).toEqual([
      ["Bay Paint", "general_liability", "missing"],
      ["Zed Electric", "workers_comp", "expired"],
      ["Zed Electric", "general_liability", "expiring"],
    ]);
  });

  it("skips a subcontract with a blank vendor", () => {
    expect(subCertificateGaps([job("  ")], [], TODAY)).toEqual([]);
  });
});

describe("certificateRequestEmail", () => {
  it("lists each coverage with its job and the old expiry", () => {
    const { subject, body } = certificateRequestEmail({
      company: "Test Mechanical",
      vendor: "Ace Drywall",
      items: [
        { kind: "general_liability", projectName: "Main St Clinic", expiresOn: "2026-11-01" },
        { kind: "workers_comp", projectName: null, expiresOn: null },
      ],
      gcName: "Big Builder",
    });
    expect(subject).toBe("Certificate of insurance needed: Ace Drywall");
    expect(body).toContain(
      "- General liability for Main St Clinic (the one we have expired or expires 2026-11-01)",
    );
    expect(body).toContain("- Workers' compensation\n");
    expect(body).toContain("Big Builder and Test Mechanical as additional insured");
    expect(body.endsWith("Test Mechanical")).toBe(true);
  });
});
