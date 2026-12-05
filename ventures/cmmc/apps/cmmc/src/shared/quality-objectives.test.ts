import { describe, expect, it } from "vitest";
import { reviewFacts } from "./management-review";
import {
  calibrationsDue,
  correctiveActionFromObjective,
  FACTS_LISTED,
  feedMonth,
  feedResults,
  figure,
  gaugeFeedMonth,
  isMonth,
  meetsTarget,
  missedRun,
  monthsBetween,
  objectiveFacts,
  objectiveStanding,
  objectivesCsv,
  type QualityObjectiveLike,
  sameResults,
  targetText,
  upsertResult,
  validateObjective,
  validateResult,
} from "./quality-objectives";

const otd = (over: Partial<QualityObjectiveLike> = {}): QualityObjectiveLike => ({
  id: "qob_1",
  title: "On-time delivery",
  measure: "Orders shipped by the promised date / orders shipped",
  unit: "%",
  direction: "at_least",
  target: 95,
  owner: "Dana",
  startMonth: "2026-01",
  retiredOn: null,
  results: [],
  ...over,
});

const r = (month: string, value: number, note = "") => ({ month, value, note });

describe("months", () => {
  it("reads YYYY-MM and walks months across a year end", () => {
    expect(isMonth("2026-12")).toBe(true);
    expect(isMonth("2026-13")).toBe(false);
    expect(isMonth("2026-1")).toBe(false);
    expect(monthsBetween("2025-11", "2026-02")).toEqual([
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-02",
    ]);
    expect(monthsBetween("2026-03", "2026-02")).toEqual([]);
  });
});

describe("targets", () => {
  it("checks a floor and a ceiling, with the unit beside the number", () => {
    expect(meetsTarget(otd(), 95)).toBe(true);
    expect(meetsTarget(otd(), 94.9)).toBe(false);
    const ppm = otd({ direction: "at_most", target: 500, unit: "ppm" });
    expect(meetsTarget(ppm, 500)).toBe(true);
    expect(meetsTarget(ppm, 501)).toBe(false);
    expect(targetText(otd())).toBe("at least 95%");
    expect(targetText(ppm)).toBe("at most 500 ppm");
    expect(figure(0.1 + 0.2, "")).toBe("0.3");
  });
});

describe("validation", () => {
  it("needs a name, a measure and a first month; retiring cannot precede it", () => {
    expect(validateObjective(otd())).toEqual([]);
    expect(validateObjective(otd({ title: " ", measure: "" }))).toHaveLength(2);
    expect(validateObjective(otd({ startMonth: "2026" }))).toEqual([
      "Give the first month as YYYY-MM.",
    ]);
    expect(validateObjective(otd({ retiredOn: "2025-12-31" }))).toEqual([
      "An objective cannot be retired before its first month.",
    ]);
  });
  it("refuses a result for a month not yet started or before the first month", () => {
    expect(validateResult(otd(), r("2026-11", 96), "2026-11-28")).toEqual([]);
    expect(validateResult(otd(), r("2026-12", 96), "2026-11-28")[0]).toMatch(/has started/);
    expect(validateResult(otd(), r("2025-12", 96), "2026-11-28")[0]).toMatch(/starts in 2026-01/);
  });
  it("keeps one result per month, the later write winning, in month order", () => {
    const out = upsertResult([r("2026-03", 90), r("2026-01", 97)], r("2026-03", 93, " late PO "));
    expect(out).toEqual([r("2026-01", 97), r("2026-03", 93, "late PO")]);
  });
});

describe("objectiveStanding", () => {
  const o = otd({ results: [r("2026-01", 97), r("2026-02", 92), r("2026-04", 96)] });
  it("counts months met, finds the gaps, and leaves the running month alone until recorded", () => {
    const s = objectiveStanding(o, "2026-01-01", "2026-05-20", "2026-05-20");
    expect(s.expected).toEqual(["2026-01", "2026-02", "2026-03", "2026-04"]);
    expect(s.met).toBe(2);
    expect(s.missing).toEqual(["2026-03"]);
    expect(s.latest).toMatchObject({ month: "2026-04", met: true });
  });
  it("starts at the first month and stops at the retired month", () => {
    const s = objectiveStanding(
      otd({ startMonth: "2026-03", retiredOn: "2026-04-15", results: [r("2026-03", 99)] }),
      "2025-11-01",
      "2026-10-31",
      "2026-11-28",
    );
    expect(s.expected).toEqual(["2026-03", "2026-04"]);
    expect(s.missing).toEqual(["2026-04"]);
  });
});

describe("objectiveFacts", () => {
  it("is empty with no objective in the period, so the meeting must write a note", () => {
    expect(objectiveFacts([], "2026-01-01", "2026-11-28", "2026-11-28")).toEqual([]);
    expect(
      objectiveFacts([otd({ startMonth: "2027-01" })], "2026-01-01", "2026-11-28", "2026-11-28"),
    ).toEqual([]);
  });
  it("reports each objective's months met, latest result and missing months", () => {
    const lines = objectiveFacts(
      [
        otd({ results: [r("2026-09", 96), r("2026-10", 93)] }),
        otd({
          id: "qob_2",
          title: "Customer returns",
          direction: "at_most",
          target: 500,
          unit: "ppm",
          startMonth: "2026-09",
          results: [r("2026-09", 300), r("2026-10", 200)],
        }),
      ],
      "2026-09-01",
      "2026-11-20",
      "2026-11-20",
    );
    expect(lines).toEqual([
      "2 quality objectives tracked in the period; 1 of 2 met the target in the latest month recorded.",
      "Customer returns (at most 500 ppm): met in 2 of 2 months recorded; latest 2026-10 at 200 ppm.",
      "On-time delivery (at least 95%): met in 1 of 2 months recorded; latest 2026-10 at 93%, short of the target.",
    ]);
  });
  it("says when nothing was recorded, and when an objective was retired in the period", () => {
    const lines = objectiveFacts(
      [otd({ startMonth: "2026-09", retiredOn: "2026-10-05" })],
      "2026-09-01",
      "2026-11-20",
      "2026-11-20",
    );
    expect(lines[0]).toMatch(/no results recorded for the period/);
    expect(lines[1]).toBe(
      "On-time delivery (at least 95%): no results recorded in the period; 2 months with no result (2026-09, 2026-10); retired 2026-10-05.",
    );
  });
  it("lists the first few and counts the rest", () => {
    const many = Array.from({ length: FACTS_LISTED + 3 }, (_, i) =>
      otd({ id: `q${i}`, title: `Objective ${String(i).padStart(2, "0")}` }),
    );
    const lines = objectiveFacts(many, "2026-01-01", "2026-01-31", "2026-02-01");
    expect(lines).toHaveLength(FACTS_LISTED + 2);
    expect(lines.at(-1)).toBe("3 more on the Reviews tab.");
  });
  it("fills the review's objectives input", () => {
    const f = reviewFacts({
      periodFrom: "2026-09-01",
      periodTo: "2026-11-20",
      today: "2026-11-20",
      previous: null,
      correctiveActions: [],
      audits: [],
      findings: [],
      gauges: [],
      calibrations: [],
      suppliers: [],
      incidents: [],
      objectives: [otd({ results: [r("2026-10", 99)] })],
    });
    expect(f.objectives[0]).toMatch(/^1 quality objective tracked/);
    expect(f.objectives[1]).toMatch(
      /met in 1 of 1 month recorded; latest 2026-10 at 99%; 1 month with no result \(2026-09\)/,
    );
  });
});

describe("objectivesCsv", () => {
  it("writes a row per month and defuses formulas in text but not negative numbers", () => {
    const csv = objectivesCsv([
      otd({
        title: "=HYPERLINK(1)",
        direction: "at_most",
        target: 0,
        unit: "days",
        results: [r("2026-01", -2, 'said "ok"')],
      }),
    ]);
    const [head, row] = csv.trim().split("\r\n");
    expect(head).toBe("Objective,Measure,Target,Owner,Month,Result,Met target,Note");
    expect(row).toBe(
      `'=HYPERLINK(1),Orders shipped by the promised date / orders shipped,at most 0 days,Dana,2026-01,-2,yes,"said ""ok"""`,
    );
  });
});

describe("missedRun", () => {
  const ca = (month: string, value: number, ref: string) => ({
    ...r(month, value),
    correctiveActionRef: ref,
  });
  it("counts the latest results missed in consecutive months, across a year end", () => {
    const o = otd({
      results: [
        r("2026-02", 91),
        r("2026-10", 96),
        r("2026-11", 93),
        r("2026-12", 90),
        r("2027-01", 94),
      ],
    });
    expect(missedRun(o).months.map((m) => m.month)).toEqual(["2026-11", "2026-12", "2027-01"]);
  });
  it("is empty when the latest month met the target, and stops at a met month or a gap", () => {
    expect(missedRun(otd({ results: [r("2026-09", 90), r("2026-10", 96)] })).months).toEqual([]);
    const gap = otd({ results: [r("2026-07", 90), r("2026-09", 90), r("2026-10", 91)] });
    expect(missedRun(gap).months.map((m) => m.month)).toEqual(["2026-09", "2026-10"]);
    // Reads unsorted results and "at most" targets.
    const ppm = otd({
      direction: "at_most",
      target: 500,
      unit: "ppm",
      results: [r("2026-10", 800), r("2026-09", 650)],
    });
    expect(missedRun(ppm).months.map((m) => m.month)).toEqual(["2026-09", "2026-10"]);
  });
  it("finds the corrective action raised on the run, and not one from an earlier run", () => {
    const o = otd({
      results: [
        ca("2026-06", 90, "CA-0001"),
        r("2026-07", 90),
        r("2026-08", 97),
        r("2026-09", 90),
        ca("2026-10", 91, "CA-0003"),
      ],
    });
    expect(missedRun(o).correctiveActionRef).toBe("CA-0003");
    const older = otd({
      results: [
        ca("2026-06", 90, "CA-0001"),
        r("2026-07", 90),
        r("2026-08", 97),
        r("2026-09", 90),
        r("2026-10", 91),
      ],
    });
    expect(missedRun(older).correctiveActionRef).toBeNull();
  });
  it("keeps a raised action when a month's figure is corrected", () => {
    const out = upsertResult([ca("2026-10", 91, "CA-0002")], r("2026-10", 92, "recount"));
    expect(out).toEqual([{ ...r("2026-10", 92, "recount"), correctiveActionRef: "CA-0002" }]);
  });
  it("drafts the nonconformity from the objective and each missed month", () => {
    const { nonconformity } = correctiveActionFromObjective(otd(), [
      r("2026-09", 91),
      r("2026-10", 88.5, " two late POs "),
    ]);
    expect(nonconformity).toBe(
      'Quality objective "On-time delivery" (at least 95%) missed its target 2 months running: 2026-09 at 91%, 2026-10 at 88.5%.\n' +
        "Measured as: Orders shipped by the promised date / orders shipped\n" +
        "2026-10: two late POs",
    );
  });
});

describe("objectives fed from the NCR log", () => {
  const ncrs = [
    { ref: "NCR-0001", foundOn: "2026-09-03", quantity: 6, costCents: 12_050 },
    { ref: "NCR-0002", foundOn: "2026-09-28", quantity: 4, costCents: null },
    { ref: "NCR-0003", foundOn: "2026-10-30", quantity: 2, costCents: 3_000 },
    { ref: "NCR-0004", foundOn: "2026-11-01", quantity: 1, costCents: 100 },
    { ref: "NCR-0005", foundOn: "2026-12-01", quantity: 9, costCents: 99_900 },
  ];
  it("works out each feed for a month, with the NCRs it came from", () => {
    expect(feedMonth("ncr_count", ncrs, "2026-09")).toEqual({
      value: 2,
      note: "From the NCR log: 2 NCRs (NCR-0001, NCR-0002).",
    });
    expect(feedMonth("ncr_pieces", ncrs, "2026-09").value).toBe(10);
    expect(feedMonth("ncr_cost", ncrs, "2026-09")).toEqual({
      value: 120.5,
      note: "From the NCR log: 2 NCRs (NCR-0001, NCR-0002); 1 with no cost recorded, counted as nothing.",
    });
    expect(feedMonth("ncr_cost", ncrs, "2026-08")).toEqual({
      value: 0,
      note: "From the NCR log: no NCRs found this month.",
    });
    const many = ["a", "b", "c", "d", "e"].map((r) => ({ ...ncrs[0], ref: r }) as (typeof ncrs)[0]);
    expect(feedMonth("ncr_count", many, "2026-09").note).toContain("a, b, c and 2 more");
  });

  it("fills ended months from the first month to the retired month, keeping CA links", () => {
    const o = {
      startMonth: "2026-08",
      retiredOn: null,
      results: [{ month: "2026-10", value: 9, note: "typed", correctiveActionRef: "CA-0002" }],
    };
    const r = feedResults(o, "ncr_count", { ncrs }, "2026-12-01");
    expect(r.map((x) => [x.month, x.value])).toEqual([
      ["2026-08", 0],
      ["2026-09", 2],
      ["2026-10", 1],
      ["2026-11", 1],
    ]);
    expect(r[2]?.correctiveActionRef).toBe("CA-0002");
    expect(r[1]?.correctiveActionRef).toBeUndefined();
    expect(
      feedResults({ ...o, retiredOn: "2026-09-15" }, "ncr_count", { ncrs }, "2026-12-01").map(
        (x) => x.month,
      ),
    ).toEqual(["2026-08", "2026-09"]);
    expect(
      feedResults({ ...o, startMonth: "2026-12" }, "ncr_count", { ncrs }, "2026-12-01"),
    ).toEqual([]);
    expect(sameResults(r, feedResults(o, "ncr_count", { ncrs }, "2026-12-01"))).toBe(true);
    expect(sameResults(r, feedResults(o, "ncr_pieces", { ncrs }, "2026-12-01"))).toBe(false);
  });
});

describe("objectives fed from the gauge list", () => {
  const cal = (
    gaugeId: string,
    calibratedOn: string,
    dueOn: string | null,
    asFound: "in_tolerance" | "out_of_tolerance" = "in_tolerance",
    inUse = true,
  ) => ({ gaugeId, tag: gaugeId.toUpperCase(), inUse, calibratedOn, dueOn, asFound });
  const cals = [
    // G1: due 2026-09-15, calibrated 2026-09-10 (on time); due again 2027-03-10.
    cal("g1", "2026-03-15", "2026-09-15"),
    cal("g1", "2026-09-10", "2027-03-10"),
    // G2: due 2026-09-20, calibrated 2026-10-02 (late), found out of tolerance.
    cal("g2", "2025-09-20", "2026-09-20"),
    cal("g2", "2026-10-02", "2027-10-02", "out_of_tolerance"),
    // G3: due 2026-09-30, never calibrated again and still in use (late).
    cal("g3", "2026-03-30", "2026-09-30"),
    // G4: due 2026-09-05, never calibrated again but since retired (left out).
    cal("g4", "2026-03-05", "2026-09-05", "in_tolerance", false),
    // G5: calibrated on its due date (on time).
    cal("g5", "2026-08-09", "2026-10-09"),
    cal("g5", "2026-10-09", null, "out_of_tolerance"),
  ];

  it("checks each due date in the month against the gauge's next calibration", () => {
    expect(calibrationsDue(cals, "2026-09")).toEqual([
      { tag: "G1", dueOn: "2026-09-15", onTime: true },
      { tag: "G2", dueOn: "2026-09-20", onTime: false },
      { tag: "G3", dueOn: "2026-09-30", onTime: false },
    ]);
    expect(calibrationsDue(cals, "2026-10")).toEqual([
      { tag: "G5", dueOn: "2026-10-09", onTime: true },
    ]);
  });

  it("gives the share done on time, naming the late ones", () => {
    expect(gaugeFeedMonth("cal_on_time", cals, "2026-09")).toEqual({
      value: 33.3,
      note: "From the gauge list: 1 of 3 calibrations due done on time; late: G2 (due 2026-09-20), G3 (due 2026-09-30).",
    });
    expect(gaugeFeedMonth("cal_on_time", cals, "2026-10").value).toBe(100);
    expect(gaugeFeedMonth("cal_on_time", cals, "2026-07")).toEqual({
      value: 100,
      note: "From the gauge list: no calibrations fell due this month.",
    });
  });

  it("counts gauges found out of tolerance by the day they were calibrated", () => {
    expect(gaugeFeedMonth("cal_out_of_tolerance", cals, "2026-10")).toEqual({
      value: 2,
      note: "From the gauge list: 2 of 2 calibrations found out of tolerance (G2, G5).",
    });
    expect(gaugeFeedMonth("cal_out_of_tolerance", cals, "2026-09").note).toBe(
      "From the gauge list: 1 calibration, none found out of tolerance.",
    );
    expect(gaugeFeedMonth("cal_out_of_tolerance", cals, "2026-06").value).toBe(0);
  });

  it("fills ended months like the NCR feeds", () => {
    const o = { startMonth: "2026-09", retiredOn: null, results: [] };
    const r = feedResults(o, "cal_on_time", { calibrations: cals }, "2026-11-20");
    expect(r.map((x) => [x.month, x.value])).toEqual([
      ["2026-09", 33.3],
      ["2026-10", 100],
    ]);
  });
});
