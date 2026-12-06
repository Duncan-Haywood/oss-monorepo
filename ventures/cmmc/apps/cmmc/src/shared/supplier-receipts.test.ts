import { describe, expect, it } from "vitest";
import { reviewFacts } from "./management-review";
import { derivedMonth, FEED_DEFAULTS, feedSource } from "./quality-objectives";
import {
  DEFAULT_REVIEW_POLICY,
  daysLate,
  type FeedReceipt,
  performanceOf,
  type ReceiptLike,
  receiptFacts,
  receiptsCsv,
  receiptsOnTimeMonth,
  receiptsRejectedMonth,
  type SupplierPerformance,
  type SupplierReviewStatus,
  supplierPerformance,
  supplierReviewFacts,
  supplierReviews,
  supplierReviewsCsv,
  validateReceipt,
  validateReviewPolicy,
  validateSupplierReview,
} from "./supplier-receipts";

const rcpt = (over: Partial<ReceiptLike> = {}): ReceiptLike => ({
  id: "r1",
  supplierId: "sup_a",
  poRef: "PO 1",
  item: "",
  dueOn: "2026-10-10",
  receivedOn: "2026-10-10",
  quantity: 10,
  rejectedQty: 0,
  ncrRef: "",
  notes: "",
  ...over,
});
const feed = (over: Partial<FeedReceipt> = {}): FeedReceipt => ({
  supplierName: "Acme Anodizing",
  poRef: "PO 1",
  dueOn: "2026-10-10",
  receivedOn: "2026-10-10",
  quantity: 10,
  rejectedQty: 0,
  ...over,
});

describe("validateReceipt", () => {
  const ok = { dueOn: null, receivedOn: "2026-11-30", quantity: 5, rejectedQty: 0 };
  it("accepts a plain receipt and refuses bad ones", () => {
    expect(validateReceipt(ok, "2026-12-01")).toEqual([]);
    expect(validateReceipt({ ...ok, receivedOn: "2026-12-02" }, "2026-12-01")).toEqual([
      "The date received cannot be in the future.",
    ]);
    expect(validateReceipt({ ...ok, receivedOn: "30/11/2026" }, "2026-12-01")[0]).toMatch(
      /must be a date/,
    );
    expect(validateReceipt({ ...ok, dueOn: "soon" }, "2026-12-01")[0]).toMatch(/promised date/);
    expect(validateReceipt({ ...ok, quantity: 0 }, "2026-12-01")[0]).toMatch(/whole number from 1/);
    expect(validateReceipt({ ...ok, quantity: 2.5 }, "2026-12-01")[0]).toMatch(/whole number/);
    expect(validateReceipt({ ...ok, rejectedQty: 6 }, "2026-12-01")).toEqual([
      "More pieces cannot be rejected than were received.",
    ]);
    expect(validateReceipt({ ...ok, rejectedQty: -1 }, "2026-12-01")[0]).toMatch(/0 or more/);
    // A promised date in the future is fine: an early delivery.
    expect(validateReceipt({ ...ok, dueOn: "2026-12-20" }, "2026-12-01")).toEqual([]);
  });
});

describe("daysLate", () => {
  it("counts calendar days past the promise, negative when early, null with no promise", () => {
    expect(daysLate({ dueOn: "2026-10-10", receivedOn: "2026-10-13" })).toBe(3);
    expect(daysLate({ dueOn: "2026-10-10", receivedOn: "2026-10-10" })).toBe(0);
    expect(daysLate({ dueOn: "2026-10-10", receivedOn: "2026-10-08" })).toBe(-2);
    expect(daysLate({ dueOn: null, receivedOn: "2026-10-08" })).toBeNull();
    // Across a month end.
    expect(daysLate({ dueOn: "2026-10-30", receivedOn: "2026-11-02" })).toBe(3);
  });
});

describe("supplier performance", () => {
  it("works out on time over promised receipts only, and accepted over pieces", () => {
    const p = performanceOf("sup_a", [
      rcpt({ receivedOn: "2026-10-10" }),
      rcpt({ receivedOn: "2026-10-14", quantity: 20, rejectedQty: 2, ncrRef: "NCR-0003" }),
      rcpt({ dueOn: "2026-10-01", receivedOn: "2026-10-03", rejectedQty: 1 }),
      rcpt({ dueOn: null, receivedOn: "2026-10-20", quantity: 60 }),
    ]);
    expect(p).toEqual({
      supplierId: "sup_a",
      receipts: 4,
      withDue: 3,
      onTime: 1,
      late: 2,
      onTimePct: 33.3,
      // (4 + 2) / 2
      meanDaysLate: 3,
      pieces: 100,
      rejected: 3,
      acceptedPct: 97,
      rejectedReceipts: 2,
      rejectedWithoutNcr: 1,
      lastReceivedOn: "2026-10-20",
    });
    const none = performanceOf("sup_b", [rcpt({ dueOn: null })]);
    expect(none.onTimePct).toBeNull();
    expect(none.meanDaysLate).toBeNull();
    expect(none.acceptedPct).toBe(100);
  });

  it("keeps the window and puts the worst supplier first", () => {
    const rows = [
      rcpt({ id: "1", supplierId: "good" }),
      rcpt({ id: "2", supplierId: "late", receivedOn: "2026-10-12" }),
      rcpt({ id: "3", supplierId: "late", receivedOn: "2026-10-10" }),
      rcpt({ id: "4", supplierId: "rejects", rejectedQty: 5 }),
      // Outside the window: left out entirely.
      rcpt({ id: "5", supplierId: "old", receivedOn: "2025-01-01" }),
    ];
    const list = supplierPerformance(rows, "2026-01-01", "2026-12-01");
    expect(list.map((p) => [p.supplierId, p.onTimePct, p.acceptedPct])).toEqual([
      ["late", 50, 100],
      ["rejects", 100, 50],
      ["good", 100, 100],
    ]);
  });
});

describe("the receiving-log objective feeds", () => {
  const rows = [
    feed({ receivedOn: "2026-10-09" }),
    feed({ supplierName: "Hot Spot Heat Treat", poRef: "PO 7", receivedOn: "2026-10-15" }),
    feed({ dueOn: null, receivedOn: "2026-10-20", quantity: 40, rejectedQty: 4 }),
    feed({ receivedOn: "2026-11-02", dueOn: "2026-10-30" }),
  ];
  it("gives the month's on-time share by the day each delivery arrived", () => {
    expect(receiptsOnTimeMonth(rows, "2026-10")).toEqual({
      value: 50,
      note: "From the receiving log: 1 of 2 receipts with a promised date on time; late: Hot Spot Heat Treat PO 7 (5 d).",
    });
    // Promised in October, arrived in November: late in November.
    expect(receiptsOnTimeMonth(rows, "2026-11").value).toBe(0);
    expect(receiptsOnTimeMonth(rows, "2026-09")).toEqual({
      value: 100,
      note: "From the receiving log: no receipts with a promised date arrived this month.",
    });
    expect(derivedMonth("sup_on_time", { receipts: rows }, "2026-10").value).toBe(50);
  });

  it("gives the month's rejected pieces and names the deliveries", () => {
    expect(receiptsRejectedMonth(rows, "2026-10")).toEqual({
      value: 4,
      note: "From the receiving log: 4 of 60 pieces rejected (Acme Anodizing PO 1: 4).",
    });
    expect(receiptsRejectedMonth(rows, "2026-11").note).toBe(
      "From the receiving log: 1 receipt, 10 pieces, none rejected.",
    );
    expect(receiptsRejectedMonth(rows, "2026-08")).toEqual({
      value: 0,
      note: "From the receiving log: nothing received this month.",
    });
    expect(derivedMonth("sup_rejected", { receipts: rows }, "2026-10").value).toBe(4);
  });

  it("names the receiving log as the source and fills the form's defaults", () => {
    expect(feedSource("sup_on_time")).toBe("the receiving log");
    expect(FEED_DEFAULTS.sup_on_time).toMatchObject({ unit: "%", direction: "at_least" });
    expect(FEED_DEFAULTS.sup_rejected).toMatchObject({ unit: "pieces", direction: "at_most" });
  });
});

describe("the management review's supplier performance lines", () => {
  const rows = [
    feed({ receivedOn: "2026-03-01" }),
    feed({ receivedOn: "2026-03-05", dueOn: "2026-03-01", rejectedQty: 2 }),
    feed({ supplierName: "Hot Spot Heat Treat", receivedOn: "2026-04-10", dueOn: "2026-04-01" }),
    feed({ supplierName: "Hot Spot Heat Treat", receivedOn: "2026-05-10", dueOn: null }),
    // Before the period.
    feed({ receivedOn: "2025-12-01", rejectedQty: 10 }),
  ];
  it("counts deliveries, on time, the late suppliers and rejects for the period", () => {
    expect(receiptFacts(rows, "2026-01-01", "2026-06-30")).toEqual([
      "Receiving log: 4 deliveries from 2 suppliers in the period; 1 of the 3 with a promised date on time (33.3%).",
      "Late deliveries by supplier: Acme Anodizing 1, Hot Spot Heat Treat 1.",
      "Rejected at receiving: 2 of 40 pieces (5%) on 1 delivery (Acme Anodizing).",
    ]);
    expect(receiptFacts(rows, "2027-01-01", "2027-06-30")).toEqual([]);
  });

  it("feeds the review's supplier input", () => {
    const f = reviewFacts({
      periodFrom: "2026-01-01",
      periodTo: "2026-06-30",
      today: "2026-07-01",
      previous: null,
      correctiveActions: [],
      audits: [],
      findings: [],
      gauges: [],
      calibrations: [],
      suppliers: [],
      incidents: [],
      objectives: [],
      receipts: rows,
    });
    expect(f.suppliers[0]).toMatch(/^Receiving log: 4 deliveries/);
  });
});

describe("receiptsCsv", () => {
  it("lists newest first with days late and guards formula cells", () => {
    const csv = receiptsCsv([
      { ...rcpt({ id: "a", receivedOn: "2026-10-01" }), supplierName: "Acme" },
      {
        ...rcpt({ id: "b", receivedOn: "2026-10-12", item: "=HYPERLINK()", rejectedQty: 1 }),
        supplierName: "Acme, Inc.",
      },
    ]);
    const lines = csv.trim().split("\r\n");
    expect(lines[0]).toBe(
      "Received,Supplier,PO,Item,Promised,Days late,Quantity,Rejected,NCR,Notes",
    );
    expect(lines[1]).toBe('2026-10-12,"Acme, Inc.",PO 1,\'=HYPERLINK(),2026-10-10,2,10,1,,');
    expect(lines[2]).toBe("2026-10-01,Acme,PO 1,,2026-10-10,0,10,0,,");
  });
});

describe("supplier review", () => {
  const perf = (over: Partial<SupplierPerformance> = {}): SupplierPerformance => ({
    ...performanceOf("sup_a", [rcpt()]),
    ...over,
  });
  const policy = { onTimeMin: 95, acceptedMin: 98, reviewEveryMonths: 12 };

  it("validates the marks and the interval", () => {
    expect(validateReviewPolicy(policy)).toEqual([]);
    expect(validateReviewPolicy({ ...DEFAULT_REVIEW_POLICY })).toEqual([]);
    expect(validateReviewPolicy({ ...policy, onTimeMin: 100.1 })).toHaveLength(1);
    expect(validateReviewPolicy({ ...policy, acceptedMin: -1 })).toHaveLength(1);
    expect(validateReviewPolicy({ ...policy, reviewEveryMonths: 5 })).toHaveLength(1);
  });

  it("validates a review's date and note", () => {
    expect(validateSupplierReview({ reviewedOn: "2026-11-01", note: "" }, "2026-11-26")).toEqual(
      [],
    );
    expect(
      validateSupplierReview({ reviewedOn: "2026-11-27", note: "" }, "2026-11-26"),
    ).toHaveLength(1);
    expect(
      validateSupplierReview({ reviewedOn: "26/11/2026", note: "" }, "2026-11-26"),
    ).toHaveLength(1);
    expect(
      validateSupplierReview({ reviewedOn: "2026-11-01", note: "x".repeat(2001) }, "2026-11-26"),
    ).toHaveLength(1);
  });

  it("flags only figures that exist and fall below a mark the shop set", () => {
    const today = "2026-11-26";
    const reviewed = [{ id: "sup_a", performanceReviewedOn: "2026-06-01" }];
    // Exactly on the mark passes; just under fails.
    expect(
      supplierReviews([perf({ onTimePct: 95, acceptedPct: 98 })], reviewed, policy, today)[0]
        ?.flags,
    ).toEqual([]);
    expect(
      supplierReviews([perf({ onTimePct: 94.9, acceptedPct: 97.9 })], reviewed, policy, today)[0]
        ?.flags,
    ).toEqual(["below_on_time", "below_accepted"]);
    // No promised dates: no on-time figure, so no on-time flag.
    expect(supplierReviews([perf({ onTimePct: null })], reviewed, policy, today)[0]?.flags).toEqual(
      [],
    );
    // No marks set: nothing below them.
    expect(
      supplierReviews(
        [perf({ onTimePct: 0, acceptedPct: 0 })],
        reviewed,
        DEFAULT_REVIEW_POLICY,
        today,
      )[0]?.flags,
    ).toEqual([]);
  });

  it("works out the next review, overdue on its date, and due soon within 30 days", () => {
    const p = [perf()];
    const at = (reviewedOn: string | null, today: string, months = 12) =>
      supplierReviews(
        p,
        [{ id: "sup_a", performanceReviewedOn: reviewedOn }],
        { ...policy, reviewEveryMonths: months },
        today,
      )[0];
    expect(at(null, "2026-11-26")).toMatchObject({ flags: ["never_reviewed"], nextReviewOn: null });
    expect(at("2025-11-26", "2026-11-26")).toMatchObject({
      flags: ["review_overdue"],
      nextReviewOn: "2026-11-26",
    });
    expect(at("2025-11-27", "2026-11-26")).toMatchObject({ flags: [], dueSoon: true });
    expect(at("2026-06-01", "2026-11-26")).toMatchObject({
      flags: [],
      nextReviewOn: "2027-06-01",
      dueSoon: false,
    });
    // 31 Aug + 6 months is the last day of February, not 3 March.
    expect(at("2026-08-31", "2026-11-26", 6)?.nextReviewOn).toBe("2027-02-28");
  });

  it("writes the management review's lines", () => {
    const s = (name: string, flags: SupplierReviewStatus["flags"]) => ({
      supplierId: name,
      name,
      flags,
      reviewedOn: null,
      nextReviewOn: null,
      dueSoon: false,
    });
    expect(supplierReviewFacts([], policy)).toEqual([]);
    expect(
      supplierReviewFacts([s("Acme", ["below_on_time", "review_overdue"]), s("Heat", [])], policy),
    ).toEqual([
      "Below your pass marks today (last 365 days): Acme (on time below your 95% mark).",
      "Supplier performance reviews due today: 1 supplier of 2 with deliveries (Acme).",
    ]);
    expect(supplierReviewFacts([s("Heat", [])], { ...policy, acceptedMin: null })).toEqual([
      "Every supplier with deliveries in the last 365 days meets your pass marks (on time 95%).",
      "Supplier performance reviews: all 1 with deliveries reviewed within 12 months.",
    ]);
    expect(supplierReviewFacts([s("Heat", ["never_reviewed"])], DEFAULT_REVIEW_POLICY)[0]).toBe(
      "No supplier pass marks set (Suppliers tab, Receiving log).",
    );
  });

  it("reaches the management review's supplier input", () => {
    const facts = reviewFacts({
      periodFrom: "2026-01-01",
      periodTo: "2026-11-26",
      today: "2026-11-26",
      previous: null,
      correctiveActions: [],
      audits: [],
      findings: [],
      gauges: [],
      calibrations: [],
      suppliers: [],
      incidents: [],
      objectives: [],
      supplierReview: [
        "Supplier performance reviews due today: 1 supplier of 1 with deliveries (Acme).",
      ],
    });
    expect(facts.suppliers).toContain(
      "Supplier performance reviews due today: 1 supplier of 1 with deliveries (Acme).",
    );
  });
});

describe("supplierReviewsCsv", () => {
  it("groups by supplier A to Z, newest review first, and guards formula cells", () => {
    const csv = supplierReviewsCsv([
      {
        supplierName: "Hot Spot",
        reviewedOn: "2026-03-01",
        note: "Kept",
        recordedOn: "2026-03-01",
      },
      {
        supplierName: "acme",
        reviewedOn: "2025-02-10",
        note: "First approval",
        recordedOn: "2026-11-30",
      },
      {
        supplierName: "acme",
        reviewedOn: "2026-02-10",
        note: '=cmd, "probation"',
        recordedOn: "2026-02-10",
      },
    ]);
    expect(csv.split("\r\n")).toEqual([
      "Supplier,Reviewed,Decision,Recorded",
      `acme,2026-02-10,"'=cmd, ""probation""",2026-02-10`,
      "acme,2025-02-10,First approval,2026-11-30",
      "Hot Spot,2026-03-01,Kept,2026-03-01",
      "",
    ]);
  });

  it("is a header alone with no reviews", () => {
    expect(supplierReviewsCsv([])).toBe("Supplier,Reviewed,Decision,Recorded\r\n");
  });
});
