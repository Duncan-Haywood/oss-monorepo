import { describe, expect, it } from "vitest";
import {
  correctiveActionFromNcr,
  NCR_CSV_HEADER,
  type NcrFields,
  type NcrLike,
  ncrCsv,
  ncrFacts,
  ncrReminders,
  ncrStatus,
  nextNcrRef,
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
