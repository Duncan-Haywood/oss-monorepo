// The OSHA 300 Log: cases added, numbered per year, checked against their outcome, shown as
// "Privacy case" on the log and in the CSV, totalled into the 300A, the year's summary facts saved
// and used for who keeps and files; editors only (viewers get 403), and another company's log kept
// apart, its job refused.
import type { OshaCaseDto, OshaLogDto, OshaYearDto, ProjectDto } from "@shared/api/types";
import { describe, expect, it } from "vitest";
import { addToOrg, api, call, createTestUser, setupTenant } from "./helpers";

const cut = {
  employeeName: "Sam Rivera",
  jobTitle: "Electrician",
  occurredOn: "2026-03-10",
  location: "Elm St clinic, level 2",
  description: "Laceration, left palm, from a utility knife",
  outcome: "other_recordable",
  caseType: "injury",
};
const back = {
  employeeName: "Lee Park",
  occurredOn: "2026-05-02",
  description: "Strained lower back lifting a conduit bundle",
  outcome: "days_away",
  daysAway: 6,
  daysRestricted: 10,
  caseType: "injury",
};

async function tenant() {
  const t = await setupTenant("owner");
  return { ...t, as: t.userId, base: `/api/orgs/${t.orgId}/osha-log` };
}

describe("OSHA 300 log", () => {
  it("numbers, checks, totals and exports a year's cases", async () => {
    const { base, as, orgId } = await tenant();
    const project = await call<ProjectDto>(`/api/orgs/${orgId}/projects`, {
      method: "POST",
      as,
      expect: 201,
      json: {
        name: "Elm St clinic",
        gcName: "Harbor Builders",
        originalContractSumCents: 10_000_000,
      },
    });

    const empty = await call<OshaLogDto>(`${base}?year=2026`, { as });
    expect(empty.cases).toEqual([]);
    expect(empty.summary.cases).toBe(0);
    expect(empty.dates).toMatchObject({ postBy: "2027-02-01", submitBy: "2027-03-02" });
    expect(empty.missing).toContain("the company executive's certification");

    const a = await call<OshaCaseDto>(`${base}/cases`, {
      method: "POST",
      as,
      expect: 201,
      json: { ...cut, projectId: project.id },
    });
    expect(a).toMatchObject({
      caseNumber: "1",
      projectName: "Elm St clinic",
      logName: "Sam Rivera",
    });
    const b = await call<OshaCaseDto>(`${base}/cases`, {
      method: "POST",
      as,
      expect: 201,
      json: back,
    });
    expect(b.caseNumber).toBe("2");
    // A privacy concern case keeps the name for the confidential list and prints "Privacy case".
    const c = await call<OshaCaseDto>(`${base}/cases`, {
      method: "POST",
      as,
      expect: 201,
      json: {
        ...cut,
        employeeName: "Jo Banks",
        description: "Needlestick from a discarded syringe in a ceiling cavity",
        privacyReason: "contaminated_sharps",
      },
    });
    expect(c).toMatchObject({ caseNumber: "3", employeeName: "Jo Banks", logName: "Privacy case" });
    // Next year's first case starts at 1 again.
    const d = await call<OshaCaseDto>(`${base}/cases`, {
      method: "POST",
      as,
      expect: 201,
      json: { ...cut, occurredOn: "2027-01-04" },
    });
    expect(d.caseNumber).toBe("1");

    // Refused: a number already used that year, days away on an "other" case, more than 180 days,
    // an employee's request on an injury, a job of another company's.
    await call(`${base}/cases`, {
      method: "POST",
      as,
      expect: 400,
      json: { ...cut, caseNumber: "2" },
    });
    await call(`${base}/cases`, { method: "POST", as, expect: 400, json: { ...cut, daysAway: 3 } });
    await call(`${base}/cases`, {
      method: "POST",
      as,
      expect: 400,
      json: { ...back, daysAway: 181 },
    });
    await call(`${base}/cases`, {
      method: "POST",
      as,
      expect: 400,
      json: { ...cut, privacyReason: "illness_on_request" },
    });

    // An update is checked as a whole: the transfer days make the cut a transfer case.
    await call(`${base}/cases/${a.id}`, {
      method: "PATCH",
      as,
      expect: 400,
      json: { daysRestricted: 4 },
    });
    const a2 = await call<OshaCaseDto>(`${base}/cases/${a.id}`, {
      method: "PATCH",
      as,
      json: { daysRestricted: 4, outcome: "job_transfer" },
    });
    expect(a2).toMatchObject({ outcome: "job_transfer", daysRestricted: 4, caseNumber: "1" });

    const log = await call<OshaLogDto>(`${base}?year=2026`, { as });
    expect(log.cases.map((x) => x.caseNumber)).toEqual(["1", "2", "3"]);
    expect(log.summary).toMatchObject({
      cases: 3,
      deaths: 0,
      daysAwayCases: 1,
      transferCases: 1,
      otherCases: 1,
      daysAway: 6,
      daysRestricted: 14,
    });
    expect(log.years).toEqual([2027, 2026]);

    const csvRes = await api(`${base}/2026.csv`, { as });
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers.get("Content-Type")).toContain("text/csv");
    const csv = await csvRes.text();
    const lines = csv.trim().split("\r\n");
    expect(lines).toHaveLength(4);
    expect(lines[3]).toContain("Privacy case");
    expect(csv).not.toContain("Jo Banks");
    expect(lines[2]).toBe(
      "2,Lee Park,,2026-05-02,,Strained lower back lifting a conduit bundle,,X,,,6,10,Injury",
    );

    await call(`${base}/cases/${d.id}`, { method: "DELETE", as });
    expect((await call<OshaLogDto>(`${base}?year=2026`, { as })).years).toEqual([2026]);
    expect((await api(`${base}/cases/${d.id}`, { method: "DELETE", as })).status).toBe(404);
  });

  it("saves the year's summary facts and says who keeps and files", async () => {
    const { base, as, orgId } = await tenant();
    await call<OshaYearDto>(`${base}/years/2025`, {
      method: "PUT",
      as,
      json: { peakEmployees: 14 },
    });
    const saved = await call<OshaYearDto>(`${base}/years/2026`, {
      method: "PUT",
      as,
      json: {
        establishmentName: "Test Mechanical, field crews",
        establishmentAddress: "12 Shop Rd, Springfield",
        naics: "238220",
        peakEmployees: 31,
        averageEmployees: 24,
        hoursWorked: 49_920,
        certifiedBy: "Dana Owner",
        certifiedTitle: "President",
        certifiedOn: "2027-01-15",
      },
    });
    expect(saved.averageEmployees).toBe(24);
    const log = await call<OshaLogDto>(`${base}?year=2026`, { as });
    expect(log.missing).toEqual([]);
    expect(log.coverage).toMatchObject({ mustKeep: true, file300A: true, file300And301: false });

    // The 300A to post: the saved facts, no draft band once nothing is missing.
    const pdfRes = await api(`${base}/2026-300a.pdf`, { as });
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers.get("Content-Type")).toBe("application/pdf");
    expect(pdfRes.headers.get("Content-Disposition")).toContain("osha-300a-2026.pdf");
    const pdf = await pdfRes.text();
    expect(pdf.startsWith("%PDF-")).toBe(true);
    expect(pdf).toContain("(Test Mechanical, field crews)");
    expect(pdf).toContain("(49,920)");
    expect(pdf).not.toContain("DRAFT");
    expect(log.companyPhone).toBeNull();

    // The phone saved under Company details fills the certification's "Phone".
    await call(`/api/orgs/${orgId}/company`, {
      method: "PATCH",
      as,
      json: { phone: " 217-555-0188 " },
    });
    expect((await call<OshaLogDto>(`${base}?year=2026`, { as })).companyPhone).toBe("217-555-0188");
    expect(await (await api(`${base}/2026-300a.pdf`, { as })).text()).toContain("(217-555-0188)");

    await call(`${base}/years/2026`, {
      method: "PUT",
      as,
      expect: 400,
      json: { peakEmployees: 10, averageEmployees: 12 },
    });
    await call(`${base}/years/2026`, {
      method: "PUT",
      as,
      expect: 400,
      json: { certifiedOn: "2026-12-01" },
    });
    await call(`${base}/years/2026`, { method: "PUT", as, expect: 400, json: { naics: "23A" } });
    await call(`${base}/years/abcd`, { method: "PUT", as, expect: 400, json: {} });
    await call(`${base}?year=26`, { as, expect: 400 });
  });

  it("keeps the address in the parts OSHA's file upload asks, and joins them for the 300A", async () => {
    const { base, as } = await tenant();
    const saved = await call<OshaYearDto>(`${base}/years/2026`, {
      method: "PUT",
      as,
      json: {
        establishmentName: "Test Mechanical",
        establishmentStreet: "12 Shop Rd",
        establishmentCity: "Springfield",
        establishmentState: "il",
        establishmentZip: "62704",
      },
    });
    expect(saved).toMatchObject({
      establishmentStreet: "12 Shop Rd",
      establishmentCity: "Springfield",
      establishmentState: "IL",
      establishmentZip: "62704",
      establishmentAddress: "12 Shop Rd, Springfield, IL 62704",
    });
    const log = await call<OshaLogDto>(`${base}?year=2026`, { as });
    expect(log.missing).not.toContain("the establishment's address");
    // Clearing the parts clears the line they made.
    const cleared = await call<OshaYearDto>(`${base}/years/2026`, {
      method: "PUT",
      as,
      json: { establishmentName: "Test Mechanical", establishmentAddress: null },
    });
    expect(cleared.establishmentAddress).toBeNull();
    // An EIN has no field to land in: the schema is strict, and PayApps never keeps one.
    await call(`${base}/years/2026`, {
      method: "PUT",
      as,
      expect: 400,
      json: { ein: "123456789" },
    });
    await call(`${base}/years/2026`, {
      method: "PUT",
      as,
      expect: 400,
      json: { establishmentZip: "6270" },
    });
    await call(`${base}/years/2026`, {
      method: "PUT",
      as,
      expect: 400,
      json: { establishmentState: "Illinois" },
    });
  });

  it("is for editors only and keeps companies apart", async () => {
    const a = await tenant();
    const c = await call<OshaCaseDto>(`${a.base}/cases`, {
      method: "POST",
      as: a.as,
      expect: 201,
      json: cut,
    });
    const viewer = await createTestUser();
    await addToOrg(a.orgId, viewer.id, "viewer");
    await call(`${a.base}?year=2026`, { as: viewer.id, expect: 403 });
    await call(`${a.base}/2026.csv`, { as: viewer.id, expect: 403 });
    await call(`${a.base}/2026-300a.pdf`, { as: viewer.id, expect: 403 });
    await call(`${a.base}/cases`, { method: "POST", as: viewer.id, expect: 403, json: cut });

    const b = await tenant();
    expect((await api(`${a.base}?year=2026`, { as: b.as })).status).toBe(404);
    expect(
      (await api(`${b.base}/cases/${c.id}`, { method: "PATCH", as: b.as, json: { jobTitle: "x" } }))
        .status,
    ).toBe(404);
    expect((await api(`${b.base}/cases/${c.id}`, { method: "DELETE", as: b.as })).status).toBe(404);
    expect((await call<OshaLogDto>(`${b.base}?year=2026`, { as: b.as })).cases).toEqual([]);
    const bCsv = await (await api(`${b.base}/2026.csv`, { as: b.as })).text();
    expect(bCsv).not.toContain("Sam Rivera");
    // B's 300A counts none of A's cases and is a draft (nothing of B's year is entered).
    const bPdf = await (await api(`${b.base}/2026-300a.pdf`, { as: b.as })).text();
    expect(bPdf).toContain("DRAFT - not ready to post");
    expect(bPdf.match(/\(0\) Tj/g)?.length).toBe(12);
    // A's job cannot be put on B's case.
    const project = await call<ProjectDto>(`/api/orgs/${a.orgId}/projects`, {
      method: "POST",
      as: a.as,
      expect: 201,
      json: {
        name: "Elm St clinic",
        gcName: "Harbor Builders",
        originalContractSumCents: 1_000_000,
      },
    });
    await call(`${b.base}/cases`, {
      method: "POST",
      as: b.as,
      expect: 404,
      json: { ...cut, projectId: project.id },
    });
  });
});
