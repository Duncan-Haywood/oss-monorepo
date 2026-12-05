import { describe, expect, it } from "vitest";
import {
  type CustomerAnswersAffirmation,
  type CustomerAnswersInput,
  customerAnswers,
  customerAnswersCsv,
  customerAnswersMarkdown,
} from "./customer-answers";
import type { SupplierLike } from "./suppliers";

const aff = (over: Partial<CustomerAnswersAffirmation> = {}): CustomerAnswersAffirmation => ({
  level: 2,
  kind: "assessment",
  cmmcStatus: "final",
  cmmcStatusDate: "2026-03-02",
  affirmedOn: "2026-03-05",
  officialName: "Dana Ruiz",
  officialTitle: "President",
  sprsScore: 104,
  ...over,
});

const sup = (over: Partial<SupplierLike> = {}): SupplierLike => ({
  id: "s1",
  name: "Valley Anodize",
  infoFlowed: "cui",
  cots: false,
  requiredLevel: "l2_self",
  status: "final_l2_self",
  statusDate: "2026-01-10",
  affirmedOn: "2026-01-10",
  cmmcUids: "",
  clauseFlowedDown: true,
  checkedOn: "2026-01-12",
  awardedOn: "2026-01-15",
  ...over,
});

const full = (over: Partial<CustomerAnswersInput> = {}): CustomerAnswersInput => ({
  today: "2026-12-01",
  orgName: "Acme",
  legalName: "Acme Precision LLC",
  cageCode: "1ABC2",
  targetLevel: 2,
  affirmations: [aff()],
  workspaceScore: 104,
  sspImplemented: true,
  poam: [],
  providers: [
    {
      name: "GovCloud mail",
      data: "cui",
      isCsp: true,
      fedrampBasis: "FedRAMP Moderate, package F123",
    },
    { name: "Payroll", data: "neither", isCsp: true, fedrampBasis: "" },
  ],
  suppliers: [sup()],
  incidentPlan: {
    dibnetReporter: "Dana Ruiz",
    certificateHolder: "Dana Ruiz",
    certificateExpires: "2027-08-01",
    approvedOn: "2026-02-01",
  },
  ...over,
});

const byKey = (input: CustomerAnswersInput) =>
  Object.fromEntries(customerAnswers(input).answers.map((a) => [a.key, a]));

describe("customerAnswers", () => {
  it("answers every question from a complete Level 2 record", () => {
    const r = customerAnswers(full());
    expect(r.open).toBe(0);
    expect(r.answers.map((a) => a.key)).toEqual([
      "company",
      "status",
      "affirmation",
      "score",
      "due",
      "poam",
      "ssp",
      "cloud",
      "incident",
      "flowdown",
    ]);
    const a = byKey(full());
    expect(a.company?.answer).toBe("Acme Precision LLC, CAGE 1ABC2");
    expect(a.status?.answer).toContain("Final Level 2 (Self), CMMC Status Date 2026-03-02");
    expect(a.affirmation?.answer).toBe("2026-03-05, by Dana Ruiz, President.");
    expect(a.score?.answer).toContain("104 out of 110");
    // Annual affirmation one year from 2026-03-05; self-assessment three years from the status date.
    expect(a.due?.answer).toContain("Annual affirmation in SPRS: 2027-03-05");
    expect(a.due?.answer).toContain("Level 2 self-assessment, results in SPRS: 2029-03-02");
    expect(a.cloud?.answer).toBe("GovCloud mail: FedRAMP Moderate, package F123");
    expect(a.incident?.answer).toContain("approved 2026-02-01");
    expect(a.flowdown?.answer).toContain("1 supplier receives FCI or CUI");
    expect(a.flowdown?.answer).toContain("1 of them");
  });

  it("says not recorded, never guesses, on an empty workspace", () => {
    const r = customerAnswers(
      full({
        legalName: "",
        cageCode: "",
        affirmations: [],
        workspaceScore: null,
        sspImplemented: false,
        providers: [],
        suppliers: [],
        incidentPlan: null,
      }),
    );
    const a = Object.fromEntries(r.answers.map((x) => [x.key, x]));
    expect(a.company?.state).toBe("not_recorded");
    expect(a.company?.answer).toBe("Acme");
    expect(a.status?.state).toBe("not_recorded");
    expect(a.score?.state).toBe("not_recorded");
    expect(a.score?.answer).toContain("cannot compute a score");
    expect(a.due).toBeUndefined();
    expect(a.cloud?.state).toBe("not_recorded");
    expect(a.incident?.state).toBe("not_recorded");
    expect(a.flowdown?.state).toBe("not_recorded");
    expect(r.answers.every((x) => x.state === "answered" || x.fix)).toBe(true);
  });

  it("flags a SPRS score that differs from the workspace's score today", () => {
    const a = byKey(full({ workspaceScore: 96 }));
    expect(a.score?.state).toBe("attention");
    expect(a.score?.answer).toContain("104 out of 110");
    expect(a.score?.answer).toContain("computes 96 today");
  });

  it("gives the closeout date for a Conditional status and flags late POA&M items", () => {
    const a = byKey(
      full({
        affirmations: [
          aff({
            cmmcStatus: "conditional",
            cmmcStatusDate: "2026-09-01",
            affirmedOn: "2026-09-02",
            sprsScore: 92,
          }),
        ],
        workspaceScore: 92,
        poam: [
          { status: "open", scheduledCompletion: "2026-11-15" },
          { status: "open", scheduledCompletion: "2027-01-20" },
          { status: "closed", scheduledCompletion: "2026-10-01" },
        ],
      }),
    );
    expect(a.status?.state).toBe("attention");
    // 180 days after 2026-09-01.
    expect(a.poam?.answer).toContain("Closeout self-assessment due 2027-02-28");
    expect(a.poam?.answer).toContain(
      "2 open items, the last scheduled to close 2027-01-20; 1 past its scheduled date",
    );
    expect(a.poam?.state).toBe("attention");
  });

  it("flags an overdue annual affirmation", () => {
    const a = byKey(
      full({ affirmations: [aff({ affirmedOn: "2025-10-01", cmmcStatusDate: "2025-10-01" })] }),
    );
    expect(a.due?.state).toBe("attention");
    expect(a.due?.answer).toContain("overdue");
  });

  it("flags a CUI cloud service with no FedRAMP basis, and an expired certificate", () => {
    const a = byKey(
      full({
        providers: [{ name: "Box", data: "cui", isCsp: true, fedrampBasis: " " }],
        incidentPlan: {
          dibnetReporter: "Dana",
          certificateHolder: "Dana",
          certificateExpires: "2026-06-01",
          approvedOn: "2026-02-01",
        },
      }),
    );
    expect(a.cloud?.answer).toBe("Box: FedRAMP basis not recorded");
    expect(a.cloud?.state).toBe("attention");
    expect(a.incident?.answer).toContain("expired 2026-06-01");
    expect(a.incident?.state).toBe("attention");
  });

  it("gives a to-do for each gap in the incident plan, not only when every part is missing", () => {
    const plan = full().incidentPlan;
    if (!plan) throw new Error("fixture has a plan");
    // Each case misses exactly one thing; the others are in place.
    for (const over of [
      { dibnetReporter: " " },
      { certificateHolder: "" },
      { certificateExpires: "2026-06-01" },
      { approvedOn: null },
    ]) {
      const a = byKey(full({ incidentPlan: { ...plan, ...over } }));
      expect(a.incident?.state, JSON.stringify(over)).toBe("attention");
      expect(a.incident?.fix, JSON.stringify(over)).toContain("Name who files the report");
    }
    expect(byKey(full()).incident?.fix).toBeUndefined();
  });

  it("falls back to the other level's affirmation when none is recorded at the workspace's level", () => {
    const r = customerAnswers(full({ targetLevel: 2, affirmations: [aff({ level: 1 })] }));
    const a = Object.fromEntries(r.answers.map((x) => [x.key, x]));
    expect(r.level).toBe(1);
    expect(a.status?.answer).toContain("Final Level 1 (Self)");
    expect(a.status?.state).toBe("attention");
    expect(a.status?.fix).toContain("set up for Level 2 but the latest affirmation is Level 1");
    expect(a.affirmation?.answer).toContain("2026-03-05");
  });

  it("counts a supplier with a gap as not ready", () => {
    const a = byKey(
      full({
        suppliers: [sup(), sup({ id: "s2", name: "Heat Treat Co", clauseFlowedDown: false })],
      }),
    );
    expect(a.flowdown?.answer).toContain("2 suppliers receive FCI or CUI");
    expect(a.flowdown?.answer).toContain("1 of them");
    expect(a.flowdown?.state).toBe("attention");
  });

  it("leaves out the score, POA&M and SSP questions on Level 1", () => {
    const r = customerAnswers(
      full({
        targetLevel: 1,
        affirmations: [aff({ level: 1, sprsScore: null })],
        workspaceScore: null,
        providers: [],
      }),
    );
    const keys = r.answers.map((a) => a.key);
    expect(keys).not.toContain("score");
    expect(keys).not.toContain("poam");
    expect(keys).not.toContain("ssp");
    expect(r.level).toBe(1);
    const a = Object.fromEntries(r.answers.map((x) => [x.key, x]));
    expect(a.status?.answer).toContain("Final Level 1 (Self)");
    // Annual Level 1 self-assessment, one year from the status date.
    expect(a.due?.answer).toContain("2027-03-02");
    expect(a.cloud?.state).toBe("answered");
  });
});

describe("downloads", () => {
  it("guards formula cells in the CSV and quotes commas", () => {
    const csv = customerAnswersCsv(
      customerAnswers(full({ legalName: "=HYPERLINK(1)", cageCode: "X" })),
    );
    const lines = csv.trim().split("\r\n");
    expect(lines[0]).toBe("Question,Answer,Basis,From,State,To do");
    expect(lines[1]).toContain(`"'=HYPERLINK(1), CAGE X"`);
  });

  it("escapes a shop's own text in the Markdown so it cannot forge a table cell or heading", () => {
    const md = customerAnswersMarkdown(customerAnswers(full()), "Acme | # Evil");
    expect(md).toContain("# CMMC supplier information: Acme \\| \\# Evil");
    const rows = md.split("\n").filter((l) => l.startsWith("| "));
    // Header plus one row per answer, each with exactly two cells.
    expect(rows).toHaveLength(11);
    for (const r of rows) expect(r.replace(/\\\|/g, "").split("|")).toHaveLength(4);
    expect(md).toContain("not a CMMC certification");
  });
});
