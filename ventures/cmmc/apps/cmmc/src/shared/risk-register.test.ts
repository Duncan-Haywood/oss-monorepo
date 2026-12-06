import { describe, expect, it } from "vitest";
import {
  nextReviewOn,
  nextRiskRef,
  type RiskFields,
  type RiskLike,
  riskCheck,
  riskCsv,
  riskLevel,
  riskOrder,
  riskReviewLines,
  riskScore,
  riskSummary,
  validateRisk,
} from "./risk-register";

const TODAY = "2026-12-06";

const row = (p: Partial<RiskFields> = {}): RiskFields => ({
  ref: "RISK-001",
  kind: "risk",
  scope: "quality",
  title: "Single source for 17-4 bar",
  description: "",
  area: "Purchasing",
  owner: "Dana",
  likelihood: 3,
  impact: 4,
  treatment: "reduce",
  action: "Qualify a second mill",
  dueOn: "2027-02-01",
  doneOn: null,
  effect: "",
  residualLikelihood: null,
  residualImpact: null,
  assessedOn: "2026-11-01",
  reviewMonths: 12,
  caRef: "",
  closedOn: null,
  notes: "",
  ...p,
});

describe("score and band", () => {
  it("multiplies likelihood by impact and bands 1-4, 5-9, 10-16, 20-25", () => {
    expect(riskScore(3, 4)).toBe(12);
    expect([1, 4, 5, 9, 10, 16, 20, 25].map(riskLevel)).toEqual([
      "low",
      "low",
      "medium",
      "medium",
      "high",
      "high",
      "very_high",
      "very_high",
    ]);
  });
});

describe("riskCheck", () => {
  it("takes the first check that applies", () => {
    expect(riskCheck(row({ closedOn: "2026-12-01", action: "" }), TODAY)).toBe("closed");
    expect(riskCheck(row({ action: " " }), TODAY)).toBe("noAction");
    expect(riskCheck(row({ owner: "" }), TODAY)).toBe("noOwner");
    expect(riskCheck(row({ dueOn: "2026-12-05" }), TODAY)).toBe("overdue");
    // Done late is not overdue.
    expect(riskCheck(row({ dueOn: "2026-12-01", doneOn: "2026-12-03", effect: "ok" }), TODAY)).toBe(
      "inHand",
    );
    expect(riskCheck(row({ assessedOn: "2025-12-05" }), TODAY)).toBe("reviewDue");
    // Due today is not past due.
    expect(riskCheck(row({ assessedOn: "2025-12-06" }), TODAY)).toBe("underway");
    expect(riskCheck(row({ doneOn: "2026-12-01" }), TODAY)).toBe("noEffect");
    expect(riskCheck(row(), TODAY)).toBe("underway");
    expect(riskCheck(row({ treatment: "accept", action: "", owner: "" }), TODAY)).toBe("accepted");
    expect(riskCheck(row({ kind: "opportunity", treatment: "decline", action: "" }), TODAY)).toBe(
      "accepted",
    );
    expect(riskCheck(row({ kind: "opportunity", treatment: "pursue", action: "" }), TODAY)).toBe(
      "noAction",
    );
  });

  it("re-assesses on the same day the interval later, month ends clamped", () => {
    expect(nextReviewOn({ assessedOn: "2026-08-31", reviewMonths: 6 })).toBe("2027-02-28");
    expect(nextReviewOn({ assessedOn: "2026-11-01", reviewMonths: 12 })).toBe("2027-11-01");
  });
});

describe("validateRisk", () => {
  it("accepts a good row", () => {
    expect(validateRisk(row(), TODAY)).toEqual([]);
  });

  it("refuses what the register cannot score or date", () => {
    const errs = (p: Partial<RiskFields>) => validateRisk(row(p), TODAY).join(" ");
    expect(errs({ title: " " })).toContain("short name");
    expect(errs({ likelihood: 0 })).toContain("Likelihood");
    expect(errs({ impact: 2.5 })).toContain("Impact");
    expect(errs({ treatment: "pursue" })).toContain("A risk is reduced");
    expect(errs({ kind: "opportunity", treatment: "reduce" })).toContain("pursued or passed");
    expect(errs({ residualLikelihood: 2 })).toContain("both");
    expect(errs({ residualLikelihood: 2, residualImpact: 6 })).toContain("after the action");
    expect(errs({ assessedOn: "2026-12-07" })).toContain("future");
    expect(errs({ assessedOn: "0026-12-01" })).toContain("assessed date");
    expect(errs({ reviewMonths: 0 })).toContain("1 to 36");
    expect(errs({ reviewMonths: 37 })).toContain("1 to 36");
    expect(errs({ dueOn: "2026-02-31" })).toContain("due date");
    expect(errs({ doneOn: "2026-12-07" })).toContain("done date cannot");
    expect(errs({ doneOn: "2026-12-01", action: "" })).toContain("before marking it done");
    expect(errs({ closedOn: "2026-12-07" })).toContain("closing date cannot");
  });
});

describe("riskSummary", () => {
  it("counts open rows, bands, the grid, problems and the cyber assessment date", () => {
    const rows = [
      row(),
      row({ ref: "RISK-002", likelihood: 5, impact: 5, scope: "cyber", assessedOn: "2026-10-01" }),
      row({ ref: "RISK-003", scope: "both", assessedOn: "2025-11-20" }),
      row({ ref: "RISK-004", kind: "opportunity", treatment: "pursue", likelihood: 2, impact: 2 }),
      row({ ref: "RISK-005", closedOn: "2026-11-30", scope: "cyber", assessedOn: "2026-12-01" }),
    ];
    const s = riskSummary(rows, TODAY);
    expect(s).toMatchObject({
      total: 5,
      open: 4,
      openRisks: 3,
      openOpportunities: 1,
      byLevel: { low: 0, medium: 0, high: 2, very_high: 1 },
      problems: 1,
      cyberOpen: 2,
      lastCyberAssessedOn: "2026-10-01",
      nextReviewOn: "2026-11-20",
    });
    expect(s.byCheck.reviewDue).toBe(1);
    expect(s.heat[3]?.[2]).toBe(2);
    expect(s.heat[4]?.[4]).toBe(1);
    expect(s.heat.flat().reduce((a, b) => a + b, 0)).toBe(3);
  });

  it("counts rows due for re-assessment within 30 days", () => {
    const s = riskSummary(
      [row({ assessedOn: "2025-12-20" }), row({ assessedOn: "2026-06-01" })],
      TODAY,
    );
    expect(s.reviewSoon).toBe(1);
  });
});

describe("order, numbering, review lines and CSV", () => {
  const like = (id: string, p: Partial<RiskFields>): RiskLike => ({ id, ...row(p) });

  it("reads problems first, then risks by score, then opportunities, then closed", () => {
    const rows = [
      like("a", { ref: "RISK-001", likelihood: 1, impact: 1 }),
      like("b", { ref: "RISK-002", closedOn: "2026-12-01" }),
      like("c", { ref: "RISK-003", kind: "opportunity", treatment: "pursue" }),
      like("d", { ref: "RISK-004", likelihood: 5, impact: 5 }),
      like("e", { ref: "RISK-005", owner: "" }),
    ];
    expect(riskOrder(rows, TODAY).map((r) => r.ref)).toEqual([
      "RISK-005",
      "RISK-004",
      "RISK-001",
      "RISK-003",
      "RISK-002",
    ]);
  });

  it("numbers after the highest RISK-nnn", () => {
    expect(nextRiskRef([])).toBe("RISK-001");
    expect(nextRiskRef(["RISK-009", "risk-011", "R-50", "Other"])).toBe("RISK-012");
  });

  it("writes the management review lines from the register", () => {
    expect(riskReviewLines([], "2026-01-01", "2026-12-31", TODAY)).toEqual([]);
    const lines = riskReviewLines(
      [
        row({ likelihood: 5, impact: 4, doneOn: "2026-06-01", effect: "Second mill shipped" }),
        row({ ref: "RISK-002", doneOn: "2026-07-01", dueOn: "2026-06-01" }),
        row({ ref: "RISK-003", dueOn: "2026-11-01" }),
        row({
          ref: "RISK-004",
          kind: "opportunity",
          treatment: "pursue",
          assessedOn: "2025-01-01",
        }),
      ],
      "2026-01-01",
      "2026-12-31",
      TODAY,
    );
    expect(lines[0]).toBe(
      "Risk and opportunity register today: 3 open risks (3 high or very high), 1 open opportunity.",
    );
    expect(lines[1]).toBe(
      "2 actions on the register finished in the period, 1 with a recorded check that they worked.",
    );
    expect(lines[2]).toBe("Today: 1 action past due, 1 row past its re-assessment date.");
  });

  it("exports the CSV with the worked-out columns and guards formulas", () => {
    const csv = riskCsv(
      [
        like("a", { title: "=HYPERLINK(1)", residualLikelihood: 1, residualImpact: 4 }),
        like("b", {
          ref: "RISK-002",
          kind: "opportunity",
          treatment: "pursue",
          title: 'New "5-axis"',
        }),
      ],
      TODAY,
    );
    const lines = csv.split("\r\n");
    expect(lines[0]).toContain("No.,Kind,Scope,Title");
    expect(lines[1]).toContain("'=HYPERLINK(1)");
    expect(lines[1]).toContain(",12,High,Reduce it,");
    expect(lines[1]).toContain(",1,4,4,2026-11-01,12,2027-11-01,");
    expect(lines[2]).toContain('"New ""5-axis"""');
    expect(csv.endsWith("\r\n")).toBe(true);
  });
});
