// Sub-subcontractor certificates: vendor names matched loosely, the open-job gap check (missing,
// expired, expiring; job-specific and blanket certificates; archived ones ignored) and the request
// email's text.
import { describe, expect, it } from "vitest";
import type { InsuranceRequirement } from "./insurance-requirements";
import {
  certificateRequestEmail,
  gapsForVendor,
  importGapText,
  jobSubCertificateGaps,
  payWarningText,
  type SubCertificateGap,
  type SubCertificateInput,
  subCertificateGaps,
  subsToChase,
  subToChaseText,
  vendorKey,
  vendorsWithGaps,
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
    // Red team 2026-12-02: "Smith & Co." keyed as "smith and", so a certificate from "Smith" read
    // as a different vendor and the sub showed a false missing-certificate gap.
    expect(vendorKey("Smith & Co.")).toBe(vendorKey("Smith"));
    expect(vendorKey("Smith and Company, Inc.")).toBe("smith");
    expect(vendorKey("Smith & Sons")).not.toBe(vendorKey("Smith"));
  });
  it("strips dotted suffixes and stacked ones, whatever their order", () => {
    // A sub's certificate often carries its full legal name: "Co., L.L.C." or "P.C." must not
    // turn a certificate on file into a "missing" gap.
    expect(vendorKey("Ace Drywall Co., L.L.C.")).toBe("ace drywall");
    expect(vendorKey("Ace Drywall L.L.C. Co")).toBe("ace drywall");
    expect(vendorKey("Ace Drywall, P.C.")).toBe("ace drywall");
    expect(vendorKey("Ace Drywall L.P.")).toBe("ace drywall");
    expect(vendorKey("A.B.C. Drywall Inc")).toBe(vendorKey("ABC Drywall"));
  });
  it("folds accents and keeps letters outside A to Z, so two companies never share a key", () => {
    expect(vendorKey("Müller Electric")).toBe(vendorKey("Muller Electric"));
    expect(vendorKey("Øst Drywall")).not.toBe(vendorKey("St. Drywall"));
    expect(vendorKey("Ñandú Glass")).not.toBe(vendorKey("Glass"));
    expect(vendorKey("É. L. Supply LLC")).toBe("el supply");
  });
  it("keeps a name that is only a suffix word", () => {
    expect(vendorKey("Co")).toBe("co");
    expect(vendorKey("")).toBe("");
  });
  it("tells different subs apart", () => {
    expect(vendorKey("Ace Drywall")).not.toBe(vendorKey("Ace Drywall East"));
    expect(vendorKey("Phase 2 Electric")).not.toBe(vendorKey("Phase 3 Electric"));
    expect(vendorKey("Crew 19 LLC")).toBe("crew 19");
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

  it("ranks every missing row above every expired one, even for a vendor earlier in the alphabet", () => {
    const gaps = subCertificateGaps(
      [job("Able Concrete"), job("Zed Electric")],
      [
        cert({ vendor: "Able Concrete", expiresOn: "2026-11-01" }),
        cert({ id: "c2", vendor: "Able Concrete", kind: "workers_comp" }),
        cert({ id: "c3", vendor: "Zed Electric", kind: "workers_comp" }),
      ],
      TODAY,
    );
    expect(gaps.map((g) => [g.vendor, g.problem])).toEqual([
      ["Zed Electric", "missing"],
      ["Able Concrete", "expired"],
    ]);
  });

  it("does not let a renewal that has not started hide a lapse", () => {
    // GL lapsed yesterday; the renewal on file starts in two weeks. The sub is uninsured today.
    const gaps = subCertificateGaps(
      [job("Ace Drywall")],
      [
        cert({ id: "old", expiresOn: "2026-11-29" }),
        cert({ id: "new", effectiveOn: "2026-12-14", expiresOn: "2027-12-14" }),
        cert({ id: "w", kind: "workers_comp" }),
      ],
      TODAY,
    );
    expect(gaps.map((g) => [g.kind, g.problem, g.certificateId])).toEqual([
      ["general_liability", "expired", "old"],
    ]);
    expect(gaps[0]?.message).toContain("The renewal on file starts 2026-12-14");
  });

  it("reports a sub whose only certificate has not started as missing cover today", () => {
    const gaps = subCertificateGaps(
      [job("Ace Drywall")],
      [
        cert({ id: "g", effectiveOn: "2026-12-14", expiresOn: "2027-12-14" }),
        cert({ id: "w", kind: "workers_comp", effectiveOn: TODAY }),
      ],
      TODAY,
    );
    expect(gaps.map((g) => [g.kind, g.problem, g.certificateId])).toEqual([
      ["general_liability", "missing", "g"],
    ]);
    expect(gaps[0]?.message).toContain("starts 2026-12-14");
  });

  it("is quiet about an expiring certificate whose renewal starts by the expiry day, not after", () => {
    const certs = (renewalStarts: string) => [
      cert({ id: "old", expiresOn: "2026-12-10" }),
      cert({ id: "new", effectiveOn: renewalStarts, expiresOn: "2027-12-10" }),
      cert({ id: "w", kind: "workers_comp" }),
    ];
    expect(subCertificateGaps([job("Ace Drywall")], certs("2026-12-10"), TODAY)).toEqual([]);
    expect(
      subCertificateGaps([job("Ace Drywall")], certs("2026-12-20"), TODAY).map((g) => [
        g.problem,
        g.certificateId,
      ]),
    ).toEqual([["expiring", "old"]]);
  });

  it("lists general liability before workers' compensation for one sub and job", () => {
    const gaps = subCertificateGaps(
      [job("Ace Drywall")],
      [
        cert({ id: "c1", kind: "workers_comp", expiresOn: "2026-11-01" }),
        cert({ id: "c2", expiresOn: "2026-11-02" }),
      ],
      TODAY,
    );
    expect(gaps.map((g) => g.kind)).toEqual(["general_liability", "workers_comp"]);
  });

  it("skips a subcontract with a blank vendor", () => {
    expect(subCertificateGaps([job("  ")], [], TODAY)).toEqual([]);
  });

  // Red team 2026-12-01: the newest certificate was read as in force even when its effective date
  // had not come, so a sub whose policy lapsed and whose renewal starts next month read as current
  // for the weeks it was uninsured.
  it("does not count a renewal that has not started as cover today", () => {
    const gaps = subCertificateGaps(
      [job("Ace Drywall")],
      [
        cert({ id: "old", expiresOn: "2026-11-20" }),
        cert({ id: "next", effectiveOn: "2026-12-15", expiresOn: "2027-12-15" }),
        cert({ id: "wc", kind: "workers_comp" }),
      ],
      TODAY,
    );
    expect(gaps.map((g) => [g.kind, g.problem, g.certificateId])).toEqual([
      ["general_liability", "expired", "old"],
    ]);
    expect(gaps[0]?.message).toContain("2026-12-15");
  });
  it("reports a coverage whose only certificate starts later as missing today, naming the start", () => {
    const gaps = subCertificateGaps(
      [job("Ace Drywall")],
      [
        cert({ id: "next", effectiveOn: "2026-12-15", expiresOn: "2027-12-15" }),
        cert({ id: "wc", kind: "workers_comp" }),
      ],
      TODAY,
    );
    expect(gaps.map((g) => [g.kind, g.problem])).toEqual([["general_liability", "missing"]]);
    expect(gaps[0]?.message).toContain("starts 2026-12-15");
  });
  it("is quiet when a renewal on file starts by the day the current one expires", () => {
    const gaps = subCertificateGaps(
      [job("Ace Drywall")],
      [
        cert({ id: "now", expiresOn: "2026-12-10" }),
        cert({ id: "next", effectiveOn: "2026-12-10", expiresOn: "2027-12-10" }),
        cert({ id: "wc", kind: "workers_comp" }),
      ],
      TODAY,
    );
    expect(gaps).toEqual([]);
  });
  it("still warns of the expiry when the renewal on file leaves a gap after it", () => {
    const gaps = subCertificateGaps(
      [job("Ace Drywall")],
      [
        cert({ id: "now", expiresOn: "2026-12-10" }),
        cert({ id: "next", effectiveOn: "2026-12-20", expiresOn: "2027-12-20" }),
        cert({ id: "wc", kind: "workers_comp" }),
      ],
      TODAY,
    );
    expect(gaps.map((g) => [g.problem, g.certificateId, g.daysLeft])).toEqual([
      ["expiring", "now", 10],
    ]);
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

describe("subsToChase and subToChaseText", () => {
  const gap = (over: Partial<SubCertificateGap>): SubCertificateGap => ({
    vendor: "Ace Drywall",
    projectId: "p1",
    projectName: "Job 1",
    kind: "general_liability",
    problem: "missing",
    certificateId: null,
    expiresOn: null,
    daysLeft: null,
    message: "",
    ...over,
  });

  it("groups by sub with names matched loosely, worst problem first", () => {
    const rows = subsToChase([
      gap({ vendor: "Zed Roofing", problem: "expiring", expiresOn: "2026-12-01", daysLeft: 0 }),
      gap({ vendor: "Ace Drywall, Inc.", problem: "expired", expiresOn: "2026-11-01" }),
      gap({ vendor: "ACE DRYWALL LLC", projectId: "p2", projectName: "Job 2" }),
    ]);
    expect(rows.map((r) => [r.vendor, r.problem, r.gaps.length])).toEqual([
      ["Ace Drywall, Inc.", "missing", 2],
      ["Zed Roofing", "expiring", 1],
    ]);
    expect(subToChaseText(rows[1] as (typeof rows)[number])).toBe(
      "Zed Roofing: general liability expires 2026-12-01, today (Job 1).",
    );
  });

  it("lists at most four phrases a sub and counts the rest", () => {
    const gaps = [1, 2, 3, 4, 5].map((n) =>
      gap({ problem: "expired", expiresOn: `2026-11-0${n}`, projectName: `Job ${n}` }),
    );
    const [row] = subsToChase(gaps);
    expect(subToChaseText(row as NonNullable<typeof row>)).toBe(
      "Ace Drywall: general liability expired 2026-11-01 (Job 1); general liability expired 2026-11-02 (Job 2); general liability expired 2026-11-03 (Job 3); general liability expired 2026-11-04 (Job 4); and 1 more.",
    );
  });
});

describe("subCertificateGaps with flowed-down requirements", () => {
  const GL: InsuranceRequirement = {
    kind: "general_liability",
    eachOccurrenceCents: 100_000_000,
    aggregateCents: 200_000_000,
    additionalInsured: true,
    waiverOfSubrogation: false,
    primaryNoncontributory: false,
    umbrellaCounts: false,
    flowsDown: true,
  };
  const wc = cert({ id: "w", kind: "workers_comp" });
  const fullGl = cert({
    id: "g",
    eachOccurrenceCents: 100_000_000,
    aggregateCents: 200_000_000,
    additionalInsured: true,
  });

  it("checks nothing beyond GL and workers' comp when no job flows anything down", () => {
    expect(subCertificateGaps([job("Ace Drywall")], [cert({ id: "g" }), wc], TODAY)).toEqual([]);
  });

  it("is quiet when the sub's certificate meets the flowed-down requirement", () => {
    expect(subCertificateGaps([job("Ace Drywall")], [fullGl, wc], TODAY, { p1: [GL] })).toEqual([]);
  });

  it("reports a short limit and a missing endorsement as one 'short' row", () => {
    const gaps = subCertificateGaps(
      [job("Ace Drywall")],
      [cert({ id: "g", eachOccurrenceCents: 50_000_000, aggregateCents: 200_000_000 }), wc],
      TODAY,
      { p1: [GL] },
    );
    expect(gaps).toHaveLength(1);
    const [g] = gaps as [SubCertificateGap];
    expect(g.problem).toBe("short");
    expect(g.certificateId).toBe("g");
    expect(g.requirement).toEqual(GL);
    expect(g.shortfalls).toEqual([
      "Each occurrence $500,000; the job's requirements ask for $1,000,000.",
      "Additional insured is not shown on the certificate on file; the job's requirements ask for it.",
    ]);
    expect(g.message).toContain("falls short of what Main St Clinic flows down to subs");
  });

  it("calls a limit not typed 'not recorded', never met", () => {
    const [g] = subCertificateGaps([job("Ace Drywall")], [cert({ id: "g" }), wc], TODAY, {
      p1: [{ ...GL, aggregateCents: null, additionalInsured: false }],
    }) as [SubCertificateGap];
    expect(g.problem).toBe("short");
    expect(g.shortfalls).toEqual([
      "Each occurrence limit is not recorded on the certificate on file; the job's requirements ask for $1,000,000.",
    ]);
  });

  it("applies only on the job that flows it down", () => {
    const gaps = subCertificateGaps(
      [job("Ace Drywall", "p1", "Main St"), job("Ace Drywall", "p2", "Oak Ave")],
      [cert({ id: "g", eachOccurrenceCents: 50_000_000 }), wc],
      TODAY,
      { p2: [{ ...GL, aggregateCents: null, additionalInsured: false }] },
    );
    expect(gaps.map((g) => [g.projectName, g.problem])).toEqual([["Oak Ave", "short"]]);
  });

  it("counts the sub's umbrella only when the requirement allows it", () => {
    const certs = [
      cert({ id: "g", eachOccurrenceCents: 100_000_000 }),
      cert({ id: "u", kind: "umbrella", eachOccurrenceCents: 400_000_000 }),
      wc,
    ];
    const req = {
      ...GL,
      eachOccurrenceCents: 500_000_000,
      aggregateCents: null,
      additionalInsured: false,
    };
    expect(subCertificateGaps([job("Ace Drywall")], certs, TODAY, { p1: [req] })).toHaveLength(1);
    expect(
      subCertificateGaps([job("Ace Drywall")], certs, TODAY, {
        p1: [{ ...req, umbrellaCounts: true }],
      }),
    ).toEqual([]);
  });

  // Red team 2026-12-02: reading an untyped endorsement as shown ("?? true") escaped for primary
  // and non-contributory; a certificate that never says so must not meet a job that asks for it.
  it("reads endorsements the certificate does not mention as not shown", () => {
    const [g] = subCertificateGaps([job("Ace Drywall")], [fullGl, wc], TODAY, {
      p1: [{ ...GL, waiverOfSubrogation: true, primaryNoncontributory: true }],
    }) as [SubCertificateGap];
    expect(g.problem).toBe("short");
    expect(g.shortfalls).toEqual([
      "Waiver of subrogation is not shown on the certificate on file; the job's requirements ask for it.",
      "Primary and non-contributory is not shown on the certificate on file; the job's requirements ask for it.",
    ]);
  });

  it("adds a flowed-down coverage beyond GL and workers' comp as required", () => {
    const auto: InsuranceRequirement = {
      ...GL,
      kind: "auto",
      aggregateCents: null,
      additionalInsured: false,
    };
    const gaps = subCertificateGaps([job("Ace Drywall")], [fullGl, wc], TODAY, { p1: [GL, auto] });
    expect(gaps.map((g) => [g.kind, g.problem])).toEqual([["auto", "missing"]]);
  });

  it("reports an expired certificate as expired, and a short expiring one as short", () => {
    const expired = subCertificateGaps(
      [job("Ace Drywall")],
      [cert({ id: "g", expiresOn: "2026-11-01" }), wc],
      TODAY,
      { p1: [GL] },
    );
    expect(expired.map((g) => g.problem)).toEqual(["expired"]);
    const soon = subCertificateGaps(
      [job("Ace Drywall")],
      [cert({ id: "g", expiresOn: "2026-12-10" }), wc],
      TODAY,
      { p1: [GL] },
    );
    expect(soon.map((g) => g.problem)).toEqual(["short"]);
    const soonFull = subCertificateGaps(
      [job("Ace Drywall")],
      [{ ...fullGl, expiresOn: "2026-12-10" }, wc],
      TODAY,
      { p1: [GL] },
    );
    expect(soonFull.map((g) => g.problem)).toEqual(["expiring"]);
  });

  it("sorts short after expired and before expiring", () => {
    const gaps = subCertificateGaps(
      [job("A Short"), job("B Soon"), job("C Gone")],
      [
        cert({ id: "a", vendor: "A Short" }),
        cert({ id: "aw", vendor: "A Short", kind: "workers_comp" }),
        { ...fullGl, id: "b", vendor: "B Soon", expiresOn: "2026-12-10" },
        cert({ id: "bw", vendor: "B Soon", kind: "workers_comp" }),
        { ...fullGl, id: "c", vendor: "C Gone", expiresOn: "2026-11-01" },
        cert({ id: "cw", vendor: "C Gone", kind: "workers_comp" }),
      ],
      TODAY,
      { p1: [GL] },
    );
    expect(gaps.map((g) => [g.vendor, g.problem])).toEqual([
      ["C Gone", "expired"],
      ["A Short", "short"],
      ["B Soon", "expiring"],
    ]);
  });

  it("sorts a short row before an expiring one even when its vendor sorts later", () => {
    const gaps = subCertificateGaps(
      [job("A Soon"), job("Z Short")],
      [
        { ...fullGl, id: "a", vendor: "A Soon", expiresOn: "2026-12-10" },
        cert({ id: "aw", vendor: "A Soon", kind: "workers_comp" }),
        cert({ id: "z", vendor: "Z Short" }),
        cert({ id: "zw", vendor: "Z Short", kind: "workers_comp" }),
      ],
      TODAY,
      { p1: [GL] },
    );
    expect(gaps.map((g) => [g.vendor, g.problem])).toEqual([
      ["Z Short", "short"],
      ["A Soon", "expiring"],
    ]);
    expect(subsToChase(gaps).map((s) => s.vendor)).toEqual(["Z Short", "A Soon"]);
  });

  it("reads a waiver of subrogation not typed as not shown", () => {
    const [g] = subCertificateGaps([job("Ace Drywall")], [fullGl, wc], TODAY, {
      p1: [{ ...GL, waiverOfSubrogation: true }],
    }) as [SubCertificateGap];
    expect(g.problem).toBe("short");
    expect(g.shortfalls?.join(" ")).toMatch(/[Ww]aiver of subrogation/);
  });

  it("names the requirement in the request email and the weekly phrase", () => {
    const { body } = certificateRequestEmail({
      company: "Test Mechanical",
      vendor: "Ace Drywall",
      items: [
        {
          kind: "general_liability",
          projectName: "Main St",
          expiresOn: "2027-06-01",
          requirement: GL,
        },
      ],
    });
    expect(body).toContain(
      "- General liability: each occurrence $1,000,000, general aggregate $2,000,000, additional insured for Main St (the certificate we have does not show all of it)",
    );
    const [g] = subCertificateGaps([job("Ace Drywall")], [cert({ id: "g" }), wc], TODAY, {
      p1: [GL],
    });
    const [row] = subsToChase([g as SubCertificateGap]);
    expect(subToChaseText(row as ReturnType<typeof subsToChase>[number])).toBe(
      "Ace Drywall: general liability below the job's requirements (Main St Clinic).",
    );
  });
});

describe("jobSubCertificateGaps, gapsForVendor and payWarningText (the job-cost page)", () => {
  const subs = [job("Ace Drywall"), job("Bolt Electric"), job("Ace Drywall", "p2", "Oak Ave")];

  it("keeps one job's gaps and leaves missing ones out until the company keeps a certificate", () => {
    expect(jobSubCertificateGaps(subs, [], "p1", TODAY)).toEqual([]);
    const gaps = jobSubCertificateGaps(
      subs,
      [
        cert({ expiresOn: "2026-11-20", archived: true }),
        cert({ id: "c2", expiresOn: "2026-11-20" }),
      ],
      "p1",
      TODAY,
    );
    expect(gaps.every((g) => g.projectId === "p1")).toBe(true);
    expect(gaps.map((g) => [g.vendor, g.kind, g.problem])).toEqual([
      ["Ace Drywall", "workers_comp", "missing"],
      ["Bolt Electric", "general_liability", "missing"],
      ["Bolt Electric", "workers_comp", "missing"],
      ["Ace Drywall", "general_liability", "expired"],
    ]);
  });

  it("shows expired and expiring ones even when nothing else is kept", () => {
    const gaps = jobSubCertificateGaps(
      [job("Ace Drywall")],
      [cert({ expiresOn: "2026-12-10" }), cert({ id: "c2", kind: "workers_comp" })],
      "p1",
      TODAY,
    );
    expect(gaps.map((g) => g.problem)).toEqual(["expiring"]);
  });

  it("finds a sub's gaps by any spelling of its name", () => {
    const gaps = jobSubCertificateGaps(subs, [cert({ vendor: "Zed Co" })], "p1", TODAY);
    expect(gapsForVendor(gaps, "ACE Drywall, L.L.C.").map((g) => g.kind)).toEqual([
      "general_liability",
      "workers_comp",
    ]);
    expect(gapsForVendor(gaps, "")).toEqual([]);
    expect(gapsForVendor(gaps, "Ace Drywall East")).toEqual([]);
  });

  it("says what is wrong and to hold the payment", () => {
    const gaps = jobSubCertificateGaps(
      [job("Ace Drywall")],
      [cert({ expiresOn: "2026-11-20" })],
      "p1",
      TODAY,
    );
    expect(payWarningText(gaps)).toBe(
      "Ace Drywall: no workers' compensation certificate on file; general liability expired 2026-11-20. Get a current certificate before paying them.",
    );
    expect(payWarningText([])).toBeNull();
  });

  it("asks for a certificate that meets the job's requirements when one falls short", () => {
    const short: SubCertificateGap = {
      vendor: "Ace Drywall",
      projectId: "p1",
      projectName: "Main St Clinic",
      kind: "general_liability",
      problem: "short",
      certificateId: "c1",
      expiresOn: "2027-06-01",
      daysLeft: 183,
      message: "",
    };
    expect(payWarningText([short])).toBe(
      "Ace Drywall: general liability below the job's requirements. Get a certificate that meets the job's requirements before paying them.",
    );
  });

  it("asks for the renewal when every coverage is only expiring", () => {
    const gaps = jobSubCertificateGaps(
      [job("Ace Drywall")],
      [cert({ expiresOn: "2026-12-01" }), cert({ id: "c2", kind: "workers_comp" })],
      "p1",
      TODAY,
    );
    expect(payWarningText(gaps)).toBe(
      "Ace Drywall: general liability expires 2026-12-01, in 1 day. Ask for the renewal before the next payment.",
    );
  });
});

describe("vendorsWithGaps and importGapText (QuickBooks bill import)", () => {
  const gaps = jobSubCertificateGaps(
    [job("Ace Drywall"), job("Bolt Electric")],
    [
      cert({ expiresOn: "2026-11-20" }),
      cert({ id: "c2", vendor: "Bolt Electric", kind: "workers_comp", expiresOn: "2026-11-01" }),
    ],
    "p1",
    TODAY,
  );

  it("names each sub with a gap once, as first written, skipping credits and blank vendors", () => {
    expect(
      vendorsWithGaps(
        [
          { vendor: "Graybar Electric", amountCents: 100 },
          { vendor: "Ace Drywall, Inc. ", amountCents: 100 },
          { vendor: "ACE DRYWALL LLC", amountCents: 100 },
          { vendor: "Bolt Electric", amountCents: -100 },
          { vendor: null, amountCents: 100 },
          { vendor: "  ", amountCents: 100 },
        ],
        gaps,
      ),
    ).toEqual(["Ace Drywall, Inc."]);
    expect(vendorsWithGaps([{ vendor: "Ace Drywall", amountCents: 100 }], [])).toEqual([]);
  });

  it("words one, two and three subs, and says nothing for none", () => {
    expect(importGapText([])).toBeNull();
    expect(importGapText(["Ace Drywall"])).toBe(
      "Ace Drywall has an insurance gap on this job (see the lines above). Importing records the cost; check their certificates before the bill is paid.",
    );
    expect(importGapText(["Ace Drywall", "Bolt Electric"])).toMatch(
      /^Ace Drywall and Bolt Electric have an/,
    );
    expect(importGapText(["A", "B", "C"])).toMatch(/^A, B and C have an/);
  });
});
