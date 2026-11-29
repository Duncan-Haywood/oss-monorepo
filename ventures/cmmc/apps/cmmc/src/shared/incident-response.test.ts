import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { CONTROLS } from "./controls";
import {
  approvalProblems,
  certificateState,
  EMPTY_PLAN,
  IR_PHASES,
  IR_QUOTES,
  type IrPlanFields,
  type IrTestFields,
  irAttention,
  irDueDates,
  irObjectives,
  irPlanMarkdown,
  irSspLines,
  irSummaryLine,
  irTestMarkdown,
  nextTestDue,
  validatePlan,
  validateTest,
} from "./incident-response";

const full: IrPlanFields = {
  ...EMPTY_PLAN,
  lead: "Dana",
  dibnetReporter: "Dana",
  certificateHolder: "Dana",
  certificateExpires: "2027-06-30",
  internalOfficials: "Owner",
  externalAuthorities: "DoD",
  phases: Object.fromEntries(IR_PHASES.map((p) => [p.key, `${p.label} steps`])),
};
const test = (over: Partial<IrTestFields> = {}): IrTestFields => ({
  heldOn: "2026-03-31",
  kind: "tabletop",
  scenario: "Ransomware",
  participants: "",
  phases: [],
  findings: "",
  actions: [],
  ...over,
});

describe("incident response", () => {
  it("quotes 7012(c)(3) verbatim (hash pinned; re-check against the DITA source if it changes)", () => {
    const hash = createHash("sha256")
      .update(JSON.stringify(Object.values(IR_QUOTES)))
      .digest("hex");
    expect(hash).toBe(HASH);
  });

  it("names each 3.6.1 phase objective as the control library words it", () => {
    const c = CONTROLS[2].find((x) => x.id.endsWith("3.6.1"));
    const got = irObjectives(full, [], "2026-11-28", 0).filter((o) =>
      o.objective.startsWith("3.6.1"),
    );
    expect(got.map((o) => [o.objective, o.text])).toEqual(c?.objectives.map((x) => [x.id, x.text]));
    const c2 = CONTROLS[2].find((x) => x.id.endsWith("3.6.2"));
    const two = irObjectives(full, [], "2026-11-28", 0).filter((o) =>
      /^3\.6\.2\[[cd]\]$/.test(o.objective),
    );
    for (const o of two)
      expect(c2?.objectives.find((x) => x.id === o.objective)?.text).toBe(o.text);
    const c3 = CONTROLS[2].find((x) => x.id.endsWith("3.6.3"));
    expect(irObjectives(full, [], "2026-11-28", 0).at(-1)?.text).toBe(c3?.objectives[0]?.text);
  });

  it("refuses approval until every phase and both lists are written", () => {
    expect(approvalProblems(full)).toEqual([]);
    const missing = approvalProblems({ ...full, phases: { ...full.phases, recovery: " " } });
    expect(missing).toEqual(["Write the recovery procedure (3.6.1[f])."]);
    expect(approvalProblems(EMPTY_PLAN).length).toBe(4 + IR_PHASES.length);
  });

  it("validates the plan's shape", () => {
    expect(validatePlan(full)).toEqual([]);
    expect(validatePlan({ ...full, testIntervalMonths: 40 })).toHaveLength(1);
    expect(validatePlan({ ...full, approvedOn: "2026-11-01", approvedBy: "" })).toEqual([
      "Say who approved the plan.",
    ]);
    expect(validatePlan({ ...full, contacts: [{ role: "", name: "", how: "x" }] })).toHaveLength(1);
  });

  it("dates the next test from the latest one, end of month safe", () => {
    expect(nextTestDue(full, [])).toBeNull();
    expect(
      nextTestDue(full, [test({ heldOn: "2025-01-10" }), test({ heldOn: "2026-03-31" })]),
    ).toBe("2027-03-31");
    expect(nextTestDue({ testIntervalMonths: 6 }, [test({ heldOn: "2026-08-31" })])).toBe(
      "2027-02-28",
    );
  });

  it("refuses a test dated in the future or with a repeated phase", () => {
    expect(validateTest(test(), "2026-11-28")).toEqual([]);
    expect(validateTest(test({ heldOn: "2026-11-29" }), "2026-11-28")).toHaveLength(1);
    expect(validateTest(test({ phases: ["analysis", "analysis"] }), "2026-11-28")).toHaveLength(1);
    expect(validateTest(test({ scenario: " " }), "2026-11-28")).toHaveLength(1);
  });

  it("reads the certificate and test timing", () => {
    expect(certificateState(null, "2026-11-28")).toBe("unnamed");
    expect(certificateState({ ...full, certificateExpires: null }, "2026-11-28")).toBe("no_date");
    expect(certificateState(full, "2027-07-01")).toBe("expired");
    expect(certificateState(full, "2027-06-01")).toBe("expiring");
    expect(certificateState(full, "2026-11-28")).toBe("current");
    const a = irAttention(full, [test({ heldOn: "2025-10-01" })], "2026-11-28");
    expect(a.timing).toBe("overdue");
    expect(irSummaryLine(a)).toContain("Test overdue since 2026-10-01.");
    const o = irObjectives(full, [test({ heldOn: "2025-10-01" })], "2026-11-28", 2);
    expect(o.find((x) => x.objective === "3.6.3[a]")?.met).toBe(false);
    expect(o.find((x) => x.objective === "3.6.2[a]-[b]")?.note).toContain("2 incidents");
  });

  it("puts counts, never text, in the calendar dates", () => {
    const dates = irDueDates(full, [
      test({
        actions: [
          { text: "Secret part 123", owner: "Sam", dueOn: "2026-12-01", doneOn: null },
          { text: "b", owner: "", dueOn: "2026-12-01", doneOn: null },
          { text: "c", owner: "", dueOn: "2026-12-05", doneOn: "2026-11-01" },
        ],
      }),
    ]);
    expect(dates).toEqual([
      { kind: "test", due: "2027-03-31", count: 1 },
      { kind: "certificate", due: "2027-06-30", count: 1 },
      { kind: "action", due: "2026-12-01", count: 2 },
    ]);
  });

  it("writes the plan and a test as Markdown, escaping pasted headings and pipes", () => {
    const md = irPlanMarkdown(
      { ...full, lead: "Dana | boss", phases: { ...full.phases, detection: "# not a heading" } },
      { orgName: "Acme", tests: [test()], today: "2026-11-28" },
    );
    expect(md).toContain("Dana \\| boss");
    expect(md).toContain("\\# not a heading");
    expect(md).toContain("Next test due 2027-03-31.");
    expect(md).toContain(IR_QUOTES.certificate.slice(0, 40));
    const rec = irTestMarkdown(test({ phases: ["recovery", "detection"] }), { orgName: "Acme" });
    expect(rec).toContain("| Phases exercised | Detection, Recovery |");
  });
});

// Checked by script on 2026-11-28 as verbatim substrings of the DITA source pinned in ./incidents.
const HASH = "8a1955091a9694dac4bb705e5aa794073b4f5bf6a0fdebd026d78fd57a6c45e4";

describe("irSspLines (the SSP's 3.6.x lines)", () => {
  const where = "- Incident response records (Incidents tab, as of 2026-11-29): ";
  it("says nothing is recorded when there is no plan and no test", () => {
    const lines = irSspLines(null, [], "2026-11-29");
    expect(Object.keys(lines)).toEqual(["IR.L2-3.6.1", "IR.L2-3.6.2", "IR.L2-3.6.3"]);
    for (const l of Object.values(lines))
      expect(l).toBe(`${where}_No incident response plan or test recorded yet._`);
  });

  it("reads approval, phases, authorities, certificate and tests, with no names", () => {
    const lines = irSspLines(
      { ...full, approvedOn: "2026-04-01", approvedBy: "Pat Kim" },
      [test({ heldOn: "2026-03-31" })],
      "2026-11-29",
    );
    expect(lines["IR.L2-3.6.1"]).toBe(
      `${where}Plan approved on 2026-04-01. Written procedures for 6 of 6 activities (preparation, detection, analysis, containment, recovery, user response).`,
    );
    expect(lines["IR.L2-3.6.2"]).toContain(
      "Authorities to whom incidents are reported: listed in the plan. Organizational officials to whom incidents are reported: listed in the plan. DoD-approved medium assurance certificate (7012(c)(3)): holder named, expires 2027-06-30.",
    );
    expect(lines["IR.L2-3.6.3"]).toBe(
      `${where}Last tested 2026-03-31; next test due 2027-03-31. Test interval: every 12 months (the organization's choice; NIST SP 800-171 Rev. 2 sets none).`,
    );
    const all = Object.values(lines).join("\n");
    for (const name of ["Dana", "Pat Kim", "Owner", "Ransomware"]) expect(all).not.toContain(name);
  });

  it("names what is missing, a draft, an expired certificate and an overdue test", () => {
    const draft: IrPlanFields = {
      ...full,
      certificateExpires: "2026-11-01",
      externalAuthorities: " ",
      phases: { preparation: "x", detection: "y", analysis: "", containment: "z" },
    };
    const lines = irSspLines(draft, [test({ heldOn: "2025-10-01" })], "2026-11-29");
    expect(lines["IR.L2-3.6.1"]).toBe(
      `${where}Plan drafted, not approved yet. Written procedures for 3 of 6 activities (preparation, detection, analysis, containment, recovery, user response); not yet written: analysis, recovery, user response.`,
    );
    expect(lines["IR.L2-3.6.2"]).toContain(
      "Authorities to whom incidents are reported: not yet listed.",
    );
    expect(lines["IR.L2-3.6.2"]).toContain("holder named, expired 2026-11-01.");
    expect(lines["IR.L2-3.6.3"]).toContain(
      "Last tested 2025-10-01; next test due 2026-10-01 (overdue).",
    );
    expect(irSspLines({ ...EMPTY_PLAN }, [], "2026-11-29")["IR.L2-3.6.3"]).toContain(
      "No test recorded yet.",
    );
    expect(irSspLines(null, [test()], "2026-11-29")["IR.L2-3.6.1"]).toContain(
      "No plan recorded yet. Written procedures for 0 of 6",
    );
  });
});
