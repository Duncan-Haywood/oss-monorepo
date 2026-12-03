import { describe, expect, it } from "vitest";
import {
  COST_MONTHS,
  correctiveActionFromNcr,
  costWindowStart,
  formatMoney,
  NCR_COST_MAX_CENTS,
  NCR_CSV_HEADER,
  type NcrFields,
  type NcrLike,
  ncrCostSummary,
  ncrCsv,
  ncrFacts,
  ncrReminders,
  ncrStatus,
  nextNcrRef,
  parseMoney,
  repeatParts,
  validateNcr,
} from "./nonconforming";

const TODAY = "2026-11-29";

const base = (over: Partial<NcrFields> = {}): NcrFields => ({
  foundOn: "2026-11-02",
  source: "in_process",
  partNumber: "BRKT-114",
  partRev: "C",
  jobRef: "J5512",
  customer: "Acme Aero",
  supplier: "",
  quantity: 6,
  description: "Ø12.00 +0.02/-0 bore measured 11.97",
  containment: "Tagged red, moved to the MRB shelf",
  disposition: null,
  dispositionBy: "",
  dispositionOn: null,
  customerApproval: "",
  dispositionNotes: "",
  reinspectedOn: null,
  reinspectedBy: "",
  closedOn: null,
  correctiveActionRef: "",
  costCents: null,
  ...over,
});
let seq = 0;
const ncr = (over: Partial<NcrLike> = {}): NcrLike => {
  seq += 1;
  return { id: `n${seq}`, ref: `NCR-${String(seq).padStart(4, "0")}`, ...base(over), ...over };
};

describe("validateNcr", () => {
  it("accepts a fresh NCR awaiting disposition", () => {
    expect(validateNcr(base(), TODAY)).toEqual([]);
  });

  it("needs a description, a part or job, and a whole quantity of at least 1", () => {
    const e = validateNcr(
      base({ description: " ", partNumber: "", jobRef: "", quantity: 0 }),
      TODAY,
    );
    expect(e).toContain("Describe what is wrong and against which requirement.");
    expect(e).toContain("Give the part number or the job, so the parts can be found.");
    expect(e).toContain("Give the number of pieces affected as a whole number, at least 1.");
    expect(validateNcr(base({ quantity: 2.5 }), TODAY)).toHaveLength(1);
  });

  it("refuses future dates and dates out of order", () => {
    expect(validateNcr(base({ foundOn: "2026-12-01" }), TODAY)).toEqual([
      "The found date cannot be in the future.",
    ]);
    expect(
      validateNcr(
        base({ disposition: "scrap", dispositionBy: "QA", dispositionOn: "2026-11-01" }),
        TODAY,
      ),
    ).toEqual(["The disposition date cannot be before the found date."]);
    expect(validateNcr(base({ foundOn: "2026-02-30" }), TODAY)).toEqual([
      "Give the found date as a calendar date (YYYY-MM-DD).",
    ]);
  });

  it("needs who and when for a disposition, and the supplier for a return", () => {
    expect(validateNcr(base({ disposition: "scrap" }), TODAY)).toEqual([
      "Say who decided the disposition.",
      "Give the date the disposition was decided.",
    ]);
    expect(
      validateNcr(
        base({
          disposition: "return_to_supplier",
          dispositionBy: "QA",
          dispositionOn: "2026-11-03",
        }),
        TODAY,
      ),
    ).toEqual(["Name the supplier the parts go back to."]);
    expect(validateNcr(base({ dispositionBy: "QA" }), TODAY)).toEqual([
      "Choose the disposition, or clear who decided it and when.",
    ]);
  });

  it("re-inspection only for rework or repair, and needed before closing them", () => {
    const rework = {
      disposition: "rework" as const,
      dispositionBy: "QA",
      dispositionOn: "2026-11-03",
    };
    expect(validateNcr(base({ ...rework, closedOn: "2026-11-05" }), TODAY)).toEqual([
      "Record the re-inspection of the reworked or repaired parts before closing.",
    ]);
    expect(
      validateNcr(
        base({
          ...rework,
          reinspectedOn: "2026-11-04",
          reinspectedBy: "Lee",
          closedOn: "2026-11-05",
        }),
        TODAY,
      ),
    ).toEqual([]);
    expect(
      validateNcr(
        base({
          disposition: "scrap",
          dispositionBy: "QA",
          dispositionOn: "2026-11-03",
          reinspectedOn: "2026-11-04",
          reinspectedBy: "Lee",
        }),
        TODAY,
      ),
    ).toEqual(["A re-inspection is recorded only for reworked or repaired parts."]);
    expect(validateNcr(base({ closedOn: "2026-11-05" }), TODAY)).toEqual([
      "Record the disposition before closing the NCR.",
    ]);
  });
});

describe("status and reminders", () => {
  it("walks awaiting disposition -> re-inspection -> ready -> closed", () => {
    expect(ncrStatus(base())).toBe("awaiting_disposition");
    const rework = base({
      disposition: "rework",
      dispositionBy: "QA",
      dispositionOn: "2026-11-03",
    });
    expect(ncrStatus(rework)).toBe("awaiting_reinspection");
    expect(ncrStatus({ ...rework, reinspectedOn: "2026-11-04" })).toBe("ready_to_close");
    expect(ncrStatus({ ...rework, closedOn: "2026-11-05" })).toBe("closed");
    expect(
      ncrStatus(base({ disposition: "scrap", dispositionBy: "QA", dispositionOn: "2026-11-03" })),
    ).toBe("ready_to_close");
  });

  it("prompts for customer approval on use-as-is or repair, never as an error", () => {
    const n = base({ disposition: "use_as_is", dispositionBy: "QA", dispositionOn: "2026-11-03" });
    expect(validateNcr(n, TODAY)).toEqual([]);
    expect(ncrReminders(n)[0]).toMatch(/^Use as is ships parts that do not match the drawing/);
    expect(ncrReminders({ ...n, customerApproval: "Deviation D-22" })).toEqual([]);
  });

  it("asks for containment and, on a customer return, a corrective action", () => {
    const r = ncrReminders(base({ containment: "", source: "customer_return" }));
    expect(r).toHaveLength(2);
    expect(
      ncrReminders(base({ source: "customer_return", correctiveActionRef: "CA-0003" })),
    ).toEqual([]);
  });
});

describe("refs, repeats and facts", () => {
  it("numbers NCRs one past the highest in use", () => {
    expect(nextNcrRef([])).toBe("NCR-0001");
    expect(nextNcrRef(["NCR-0002", "NCR-0009", "junk"])).toBe("NCR-0010");
  });

  it("groups repeat parts case-insensitively inside the window only", () => {
    const list = [
      ncr({ partNumber: "BRKT-114", quantity: 6 }),
      ncr({ partNumber: "brkt-114 ", quantity: 2, foundOn: "2026-10-01" }),
      ncr({ partNumber: "BRKT-114", quantity: 9, foundOn: "2025-01-01" }),
      ncr({ partNumber: "SHAFT-9", quantity: 1 }),
      ncr({ partNumber: "", jobRef: "J1" }),
    ];
    const r = repeatParts(list, "2026-01-01", TODAY);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ part: "BRKT-114", ncrs: 2, pieces: 8 });
  });

  it("writes the management review's lines from the period's NCRs", () => {
    seq = 0;
    const list = [
      ncr({
        quantity: 6,
        disposition: "scrap",
        dispositionBy: "QA",
        dispositionOn: "2026-11-03",
        closedOn: "2026-11-03",
      }),
      ncr({ quantity: 2, source: "customer_return", foundOn: "2026-10-10" }),
      ncr({ partNumber: "SHAFT-9", quantity: 40, source: "receiving", foundOn: "2026-09-01" }),
      ncr({ quantity: 1, foundOn: "2025-06-01", closedOn: "2025-06-02", disposition: "scrap" }),
    ];
    expect(ncrFacts(list, "2026-01-01", "2026-12-31", TODAY)).toEqual([
      "3 nonconforming-part reports (NCRs) logged in the period, 48 pieces in all (1 in process, 1 returned by customers, 1 at receiving).",
      "Pieces by disposition: scrap 6.",
      "NCRs open today: 2, 2 still awaiting a disposition (NCR-0002, NCR-0003).",
      "Parts with more than one NCR in the period: BRKT-114 (2 NCRs, NCR-0001, NCR-0002); 1 with no corrective action raised.",
    ]);
    expect(ncrFacts([], "2026-01-01", "2026-12-31", TODAY)).toEqual([]);
  });

  it("drafts a corrective action from the NCR", () => {
    const n = ncr({ ref: "NCR-0042", disposition: "rework" });
    expect(correctiveActionFromNcr(n)).toEqual({
      nonconformity:
        "NCR-0042: 6 pieces of part BRKT-114 rev C, job J5512 found nonconforming in process on 2026-11-02.\nØ12.00 +0.02/-0 bore measured 11.97\nDisposition: rework (to the drawing).",
      containment: "Tagged red, moved to the MRB shelf",
    });
  });

  it("writes the log as CSV with formula cells neutralised", () => {
    const csv = ncrCsv([ncr({ ref: "NCR-0001", description: "=HYPERLINK(1)", quantity: 3 })]);
    const [head, row] = csv.trim().split("\r\n");
    expect(head).toBe(NCR_CSV_HEADER.join(","));
    expect(row).toContain("'=HYPERLINK(1)");
    expect(row).toContain("Awaiting disposition");
  });
});

describe("cost of nonconforming parts", () => {
  it("totals exactly twelve calendar months, this one to date and the eleven before", () => {
    // The free NCR log template's Summary shows the same twelve month rows (cmmc-site ncr-log.mjs).
    expect(COST_MONTHS).toBe(12);
    expect(costWindowStart("2026-12-15")).toBe("2026-01-01");
    expect(costWindowStart("2026-11-30")).toBe("2025-12-01");
    expect(costWindowStart("2026-01-01")).toBe("2025-02-01");
    expect(costWindowStart("2024-02-29")).toBe("2023-03-01");
    for (const today of ["2026-12-15", "2026-01-31", "2026-06-01", "2027-11-30"]) {
      const s = ncrCostSummary([], costWindowStart(today), today);
      expect(s.byMonth).toHaveLength(12);
      expect(s.byMonth.at(-1)?.label).toBe(today.slice(0, 7));
    }
  });

  it("reads amounts of money and nothing else", () => {
    expect(parseMoney("1250")).toBe(125000);
    expect(parseMoney("1,250.5")).toBe(125050);
    // Red-team 2026-12-03: a leading zero group is a decimal comma, not thousands ("€ 0,500" was 500.00).
    expect(parseMoney("€ 0,500")).toBeNull();
    expect(parseMoney("012,345")).toBeNull();
    expect(parseMoney("10,500")).toBe(1050000);
    expect(parseMoney("$1,250.50")).toBe(125050);
    expect(parseMoney("€ 80")).toBe(8000);
    expect(parseMoney("80 USD")).toBe(8000);
    expect(parseMoney("0")).toBe(0);
    expect(parseMoney("0.07")).toBe(7);
    for (const bad of ["", "-5", "80,50", "1.234", "about 300", "1,25", "12e3", "10000000.01"])
      expect(parseMoney(bad)).toBeNull();
    expect(parseMoney("10,000,000")).toBe(NCR_COST_MAX_CENTS);
  });

  it("prints cents with thousands separators and no currency sign", () => {
    expect(formatMoney(0)).toBe("0.00");
    expect(formatMoney(7)).toBe("0.07");
    expect(formatMoney(125050)).toBe("1,250.50");
    expect(formatMoney(NCR_COST_MAX_CENTS)).toBe("10,000,000.00");
    for (const c of [0, 7, 99, 100, 125050, 99999999]) expect(parseMoney(formatMoney(c))).toBe(c);
  });

  it("refuses a cost that is negative, fractional or too large", () => {
    expect(validateNcr(base({ costCents: 0 }), TODAY)).toEqual([]);
    expect(validateNcr(base({ costCents: 125050 }), TODAY)).toEqual([]);
    for (const bad of [-1, 1.5, NCR_COST_MAX_CENTS + 1, Number.NaN])
      expect(validateNcr(base({ costCents: bad }), TODAY)).toEqual([
        "Give the cost as an amount of money, zero or more.",
      ]);
  });

  it("totals the window's costed NCRs, by disposition, part and month", () => {
    const list = [
      ncr({
        costCents: 50000,
        disposition: "scrap",
        dispositionBy: "QA",
        dispositionOn: "2026-11-03",
      }),
      ncr({ partNumber: "brkt-114", costCents: 12000, foundOn: "2026-09-15" }),
      ncr({
        partNumber: "SHAFT-9",
        costCents: 30000,
        foundOn: "2026-09-01",
        disposition: "rework",
      }),
      ncr({ partNumber: "SHAFT-9", costCents: null, foundOn: "2026-10-01" }),
      ncr({ partNumber: "", jobRef: "J1", costCents: 1000, foundOn: "2026-10-02" }),
      ncr({ costCents: 99999, foundOn: "2025-08-31" }),
    ];
    const c = ncrCostSummary(list, "2026-09-01", TODAY);
    expect(c).toMatchObject({ ncrs: 5, costed: 4, totalCents: 93000 });
    expect(c.byDisposition).toEqual([
      { label: "Scrap", cents: 50000, ncrs: 1 },
      { label: "Rework", cents: 30000, ncrs: 1 },
      { label: "Not decided", cents: 13000, ncrs: 2 },
    ]);
    expect(c.costliestParts).toEqual([
      { label: "BRKT-114", cents: 62000, ncrs: 2 },
      { label: "SHAFT-9", cents: 30000, ncrs: 1 },
    ]);
    expect(c.byMonth).toEqual([
      { label: "2026-09", cents: 42000, ncrs: 2 },
      { label: "2026-10", cents: 1000, ncrs: 1 },
      { label: "2026-11", cents: 50000, ncrs: 1 },
    ]);
    expect(ncrCostSummary(list, "2025-12-01", "2026-02-15").byMonth.map((m) => m.label)).toEqual([
      "2025-12",
      "2026-01",
      "2026-02",
    ]);
  });

  it("adds a cost line to the review only when NCRs carry a cost, saying how many do", () => {
    seq = 0;
    const list = [
      ncr({
        costCents: 50000,
        disposition: "scrap",
        dispositionBy: "QA",
        dispositionOn: "2026-11-03",
      }),
      ncr({ partNumber: "SHAFT-9", costCents: 2550, foundOn: "2026-10-01" }),
      ncr({ partNumber: "SHAFT-9", foundOn: "2026-10-02" }),
    ];
    const lines = ncrFacts(list, "2026-01-01", "2026-12-31", TODAY);
    expect(lines).toContain(
      "Cost of nonconforming parts recorded on 2 of 3 NCRs: 525.50 in all (scrap 500.00, not decided 25.50). Costliest parts: BRKT-114 500.00, SHAFT-9 25.50.",
    );
    const none = ncrFacts(
      list.map((n) => ({ ...n, costCents: null })),
      "2026-01-01",
      "2026-12-31",
      TODAY,
    );
    expect(none.some((l) => l.startsWith("Cost"))).toBe(false);
  });

  it("writes the cost in the CSV", () => {
    const csv = ncrCsv([ncr({ costCents: 125050 }), ncr({ costCents: null })]);
    const [head, a, b] = csv.trim().split("\r\n");
    expect(head).toContain("Disposition notes,Cost,Re-inspected on");
    expect(a).toContain('"1,250.50"');
    expect(b).not.toContain("1,250");
  });
});
