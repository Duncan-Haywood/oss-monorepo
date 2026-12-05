// The OSHA 301 incident report for a case on the 300 Log: blank until saved, saved whole, refused when
// inconsistent, fields 1, 10 and 11 read from the case, the PDF in the full and the representative's
// copy (case section only, no name), deleted with its case; editors only, and another company's case
// is a 404.
import type { Osha301Dto, OshaCaseDto } from "@shared/api/types";
import { describe, expect, it } from "vitest";
import { addToOrg, api, call, createTestUser, setupTenant } from "./helpers";

const back = {
  employeeName: "Lee Park",
  jobTitle: "Electrician",
  occurredOn: "2026-05-02",
  description: "Strained lower back lifting a conduit bundle",
  outcome: "days_away",
  daysAway: 6,
  caseType: "injury",
};

const report = {
  employeeStreet: "4 Oak Ave",
  employeeCity: "Springfield",
  employeeState: "il",
  employeeZip: "62701",
  dateOfBirth: "1990-06-01",
  dateHired: "2021-04-12",
  sex: "male",
  physicianName: "Dr. A. Chen",
  treatedAwayFromWorksite: true,
  facilityName: "Springfield Urgent Care",
  facilityStreet: "100 Main St",
  facilityCity: "Springfield",
  facilityState: "IL",
  facilityZip: "62701",
  emergencyRoom: false,
  hospitalizedOvernight: false,
  timeBeganWork: "07:00",
  timeOfEvent: "10:15",
  activityBefore: "Lifting a bundle of conduit from the gang box onto a cart",
  whatHappened: "Twisted while lifting the bundle and felt a pull in the lower back",
  injuryOrIllness: "Strained lower back",
  objectOrSubstance: "Conduit bundle",
  completedBy: "Dana Owner",
  completedTitle: "President",
  completedPhone: "555-0100",
  completedOn: "2026-05-04",
};

async function withCase() {
  const t = await setupTenant("owner");
  const as = t.userId;
  const log = `/api/orgs/${t.orgId}/osha-log`;
  const c = await call<OshaCaseDto>(`${log}/cases`, {
    method: "POST",
    as,
    expect: 201,
    json: back,
  });
  return { ...t, as, log, c, base: `${log}/cases/${c.id}/incident-report` };
}

const pdfText = async (res: Response) => new TextDecoder("latin1").decode(await res.arrayBuffer());

describe("OSHA 301 incident report", () => {
  it("starts blank, saves whole, and prints both copies", async () => {
    const { as, base, c, log } = await withCase();
    const blank = await call<Osha301Dto>(base, { as });
    expect(blank).toMatchObject({
      caseNumber: c.caseNumber,
      employeeName: "Lee Park",
      occurredOn: "2026-05-02",
      saved: false,
      updatedAt: null,
      warnings: [],
    });
    expect(blank.missing).toContain("3) Date of birth");
    expect(blank.missing).not.toContain("18) Date of death");

    const saved = await call<Osha301Dto>(base, { method: "PUT", as, json: report });
    expect(saved.saved).toBe(true);
    expect(saved.missing).toEqual([]);
    expect(saved.fields.employeeState).toBe("IL");
    expect((await call<Osha301Dto>(base, { as })).fields.physicianName).toBe("Dr. A. Chen");

    // A PUT is the whole report: what is left out is cleared; the facility goes with "on site".
    const onSite = await call<Osha301Dto>(base, {
      method: "PUT",
      as,
      json: { ...report, treatedAwayFromWorksite: false, physicianName: undefined },
    });
    expect(onSite.fields.facilityName).toBeNull();
    expect(onSite.fields.physicianName).toBeNull();
    expect(onSite.missing).toEqual(["6) Name of physician or other health care professional"]);
    await call(base, { method: "PUT", as, json: report });

    const full = await api(`${base}.pdf`, { as });
    expect(full.status).toBe(200);
    expect(full.headers.get("Content-Type")).toBe("application/pdf");
    expect(full.headers.get("Content-Disposition")).toContain(
      `osha-301-case-${c.caseNumber}-2026.pdf`,
    );
    const fullText = await pdfText(full);
    expect(fullText.startsWith("%PDF-")).toBe(true);
    for (const s of [
      "Injury and Illness Incident Report",
      "Information about the employee",
      "Lee Park",
      "4 Oak Ave, Springfield, IL 62701",
      "Springfield Urgent Care",
      "7:00 AM",
      "10:15 AM",
      "Strained lower back",
      "Dana Owner",
    ])
      expect(fullText, s).toContain(s);

    const rep = await api(`${base}.pdf?copy=representative`, { as });
    expect(rep.headers.get("Content-Disposition")).toContain("-representative.pdf");
    const repText = await pdfText(rep);
    expect(repText).toContain("Information about the case");
    expect(repText).toContain("Strained lower back");
    for (const s of [
      "Lee Park",
      "4 Oak Ave",
      "1990-06-01",
      "Dr. A. Chen",
      "Springfield Urgent Care",
      "Information about the employee",
      "Dana Owner",
    ])
      expect(repText, s).not.toContain(s);
    await call(`${base}.pdf?copy=everything`, { as, expect: 400 });

    // Deleting the case deletes its report.
    await call(`${log}/cases/${c.id}`, { method: "DELETE", as });
    await call(base, { as, expect: 404 });
  });

  it("refuses inconsistent reports and warns about PII in fields 14 to 17", async () => {
    const { as, base } = await withCase();
    await call(base, { method: "PUT", as, expect: 400, json: { ...report, timeOfEvent: "25:00" } });
    await call(base, {
      method: "PUT",
      as,
      expect: 400,
      json: { ...report, timeCannotBeDetermined: true },
    });
    await call(base, {
      method: "PUT",
      as,
      expect: 400,
      json: { ...report, dateHired: "2026-06-01" },
    });
    // The case is days away, not a death: no date of death.
    await call(base, {
      method: "PUT",
      as,
      expect: 400,
      json: { ...report, dateOfDeath: "2026-05-09" },
    });
    await call(base, { method: "PUT", as, expect: 400, json: { ...report, employeeZip: "627" } });
    await call(base, { method: "PUT", as, expect: 400, json: { ...report, employeeState: "Ill" } });
    await call(base, { method: "PUT", as, expect: 400, json: { ...report, extra: "x" } });
    expect((await call<Osha301Dto>(base, { as })).saved).toBe(false);

    const warned = await call<Osha301Dto>(base, {
      method: "PUT",
      as,
      json: { ...report, whatHappened: "Park twisted while lifting; call 555-867-5309" },
    });
    expect(warned.warnings).toEqual([
      expect.stringMatching(/^Field 15 has the employee's name and a phone number;/),
    ]);
  });

  it("is for editors only and keeps companies apart", async () => {
    const a = await withCase();
    await call(a.base, { method: "PUT", as: a.as, json: report });
    const viewer = await createTestUser();
    await addToOrg(a.orgId, viewer.id, "viewer");
    await call(a.base, { as: viewer.id, expect: 403 });
    await call(`${a.base}.pdf`, { as: viewer.id, expect: 403 });
    await call(a.base, { method: "PUT", as: viewer.id, expect: 403, json: report });

    // B asking for A's case, under B's own org: not found, and nothing written.
    const b = await withCase();
    const foreign = `${b.log}/cases/${a.c.id}/incident-report`;
    expect((await api(foreign, { as: b.as })).status).toBe(404);
    expect((await api(`${foreign}.pdf`, { as: b.as })).status).toBe(404);
    expect((await api(foreign, { method: "PUT", as: b.as, json: report })).status).toBe(404);
    expect((await api(a.base, { as: b.as })).status).toBe(404);
    expect((await call<Osha301Dto>(a.base, { as: a.as })).fields.completedBy).toBe("Dana Owner");
  });
});
