import { describe, expect, it } from "vitest";
import {
  daysBetween,
  onTimeMonths,
  planShipmentsImport,
  shipmentCustomers,
  shipmentLinesIn,
} from "./shipments-import";

const TODAY = "2026-12-01";

// A JobBOSS-style sales order line export: order, line, customer, promised and shipped.
const ERP = [
  "Sales Order,Line,Customer,Part Number,Qty,Promised Date,Ship Date",
  "SO-1001,1,Acme Aero,BRK-220,40,10/03/2026,10/02/2026",
  "SO-1001,2,Acme Aero,BRK-221,40,10/03/2026,10/03/2026",
  "SO-1002,1,Blue Ridge Pumps,SH-9,12,10/10/2026,10/14/2026",
  "SO-1003,1,Acme Aero,PL-4,5,10/20/2026,10/31/2026",
  "SO-1004,1,Blue Ridge Pumps,SH-10,6,11/05/2026,11/05/2026",
  "SO-1005,1,Acme Aero,BRK-230,20,11/12/2026,11/13/2026",
  "SO-1006,1,Acme Aero,BRK-231,20,12/15/2026,",
  "SO-1007,1,Acme Aero,BRK-232,20,11/28/2026,12/01/2026",
].join("\n");

describe("reading a shipments export", () => {
  it("finds the columns and reads every shipped line", () => {
    const plan = planShipmentsImport(ERP, TODAY);
    expect(plan.columns).toEqual({
      promisedOn: "Promised Date",
      shippedOn: "Ship Date",
      ref: "Sales Order",
      lineNo: "Line",
      customer: "Customer",
    });
    expect(plan.issues).toEqual([]);
    expect(plan.notShipped).toBe(1);
    expect(plan.lines).toHaveLength(7);
    expect(plan.lines[0]).toEqual({
      line: 2,
      ref: "SO-1001/1",
      customer: "Acme Aero",
      promisedOn: "2026-10-03",
      shippedOn: "2026-10-02",
    });
    expect(shipmentLinesIn(ERP, TODAY)).toBe(7);
  });

  it("measures against the promise when the file also has a requested date", () => {
    const csv = [
      "Order,Requested Ship Date,Promised Ship Date,Date Shipped",
      "A1,2026-10-01,2026-10-05,2026-10-04",
    ].join("\n");
    const plan = planShipmentsImport(csv, TODAY);
    expect(plan.columns.promisedOn).toBe("Promised Ship Date");
    expect(plan.columns.shippedOn).toBe("Date Shipped");
    expect(plan.lines[0]?.promisedOn).toBe("2026-10-05");
  });

  it("reads a due date and a ship-by column as the promise, never the ship date", () => {
    const due = planShipmentsImport("Job,Due Date,Ship Date\nJ1,2026-10-01,2026-10-02", TODAY);
    expect(due.columns.promisedOn).toBe("Due Date");
    expect(due.columns.shippedOn).toBe("Ship Date");
    const by = planShipmentsImport("PO,Ship By,Shipped\nP1,2026-10-01,2026-10-01", TODAY);
    expect(by.columns.promisedOn).toBe("Ship By");
    expect(by.columns.shippedOn).toBe("Shipped");
    expect(by.columns.ref).toBe("PO");
  });

  it("detects day/month/year dates from the file, and takes the person's choice", () => {
    const csv = "Order,Due date,Ship date\nA,31/10/2026,02/11/2026\nB,03/11/2026,03/11/2026";
    const plan = planShipmentsImport(csv, TODAY);
    expect(plan.dates.order).toBe("dmy");
    expect(plan.dates.source).toBe("detected");
    expect(plan.lines.map((l) => l.promisedOn)).toEqual(["2026-10-31", "2026-11-03"]);
    const chosen = planShipmentsImport(
      "Order,Due date,Ship date\nB,03/11/2026,04/11/2026",
      TODAY,
      "dmy",
    );
    expect(chosen.lines[0]?.shippedOn).toBe("2026-11-04");
  });

  it("leaves out lines it cannot count, and says why", () => {
    const csv = [
      "Order,Promised,Shipped",
      "A,2026-10-01,2026-10-01",
      "B,,2026-10-02",
      "C,soon,2026-10-02",
      "D,2026-12-20,2026-12-24",
      "E,2026-11-01,TBD",
      ",,",
      "Total,,",
    ].join("\n");
    const plan = planShipmentsImport(csv, TODAY);
    expect(plan.lines.map((l) => l.ref)).toEqual(["A"]);
    expect(plan.notShipped).toBe(1);
    expect(plan.issues.map((i) => i.line)).toEqual([3, 4, 5, 8]);
    expect(plan.issues[0]?.message).toContain("no promised date");
    expect(plan.issues[1]?.message).toContain('"soon" is not a date');
    expect(plan.issues[2]?.message).toContain("after today");
  });

  it("refuses a file with no promised and ship date header", () => {
    const plan = planShipmentsImport("Order,Customer\nA,Acme", TODAY);
    expect(plan.lines).toEqual([]);
    expect(plan.issues[0]?.message).toContain('"Promised date" and "Ship date"');
  });

  it("finds the header below a report title, and reads a guarded cell", () => {
    const csv = [
      "Shipments report,,",
      "Printed 2026-12-01,,",
      "Packing slip,Customer due date,Actual ship date",
      "'-PS-9,2026-11-02,2026-11-02",
    ].join("\n");
    const plan = planShipmentsImport(csv, TODAY);
    expect(plan.lines[0]).toMatchObject({ line: 4, ref: "-PS-9", shippedOn: "2026-11-02" });
  });
});

describe("on-time delivery by month", () => {
  const lines = planShipmentsImport(ERP, TODAY).lines;

  it("counts each ended month's lines shipped on or before the promised date", () => {
    const months = onTimeMonths(lines, TODAY);
    expect(months.map((m) => [m.month, m.onTime, m.shipped, m.value])).toEqual([
      ["2026-10", 2, 4, 50],
      ["2026-11", 1, 2, 50],
    ]);
    expect(months[0]?.note).toBe(
      "From a shipments file: 2 of 4 lines on time (on time = shipped on or before the promised date); late: SO-1003/1 (promised 2026-10-20, shipped 2026-10-31, 11 days late), SO-1002/1 (promised 2026-10-10, shipped 2026-10-14, 4 days late).",
    );
  });

  it("leaves the current month out until it ends", () => {
    expect(onTimeMonths(lines, TODAY).some((m) => m.month === "2026-12")).toBe(false);
    expect(onTimeMonths(lines, "2027-01-02").at(-1)).toMatchObject({
      month: "2026-12",
      shipped: 1,
      onTime: 0,
    });
  });

  it("counts the days late the shop allows as on time", () => {
    const months = onTimeMonths(lines, TODAY, { graceDays: 1 });
    expect(months.map((m) => m.value)).toEqual([50, 100]);
    expect(months[1]?.note).toContain("no more than 1 day after the promised date");
    expect(onTimeMonths(lines, TODAY, { graceDays: 99 })[0]?.value).toBe(100);
  });

  it("works one customer's figure out on its own", () => {
    expect(shipmentCustomers(lines)).toEqual([
      { name: "Acme Aero", key: "acme aero", lines: 5 },
      { name: "Blue Ridge Pumps", key: "blue ridge pumps", lines: 2 },
    ]);
    const acme = onTimeMonths(lines, TODAY, { customer: "ACME aero", customerName: "Acme Aero" });
    expect(acme.map((m) => [m.month, m.onTime, m.shipped])).toEqual([
      ["2026-10", 2, 3],
      ["2026-11", 0, 1],
    ]);
    expect(acme[0]?.note).toMatch(/^From a shipments file for Acme Aero: 2 of 3 lines/);
  });

  it("names three late lines, the latest first, and counts the rest", () => {
    const many = [1, 2, 3, 4, 5].map((n) => ({
      line: n + 1,
      ref: `J${n}`,
      customer: "",
      promisedOn: "2026-10-01",
      shippedOn: `2026-10-0${n + 1}`,
    }));
    const [m] = onTimeMonths(many, TODAY);
    expect(m?.value).toBe(0);
    expect(m?.note).toContain("late: J5 (");
    expect(m?.note).toContain(
      "J3 (promised 2026-10-01, shipped 2026-10-04, 3 days late) and 2 more.",
    );
  });

  it("rounds to one decimal place and counts across a month boundary by the ship date", () => {
    const three = ["2026-10-30", "2026-10-31", "2026-11-01"].map((d, i) => ({
      line: i + 2,
      ref: `R${i}`,
      customer: "",
      promisedOn: "2026-10-31",
      shippedOn: d,
    }));
    const m = onTimeMonths(three, TODAY);
    expect(m.map((x) => [x.month, x.value])).toEqual([
      ["2026-10", 100],
      ["2026-11", 0],
    ]);
    const thirds = onTimeMonths(
      [...three.slice(0, 2), { ...three[0], line: 9, promisedOn: "2026-10-01" }] as typeof three,
      TODAY,
    );
    expect(thirds[0]?.value).toBe(66.7);
  });

  it("counts whole days, across a daylight saving change", () => {
    expect(daysBetween("2026-11-01", "2026-11-02")).toBe(1);
    expect(daysBetween("2026-03-07", "2026-03-09")).toBe(2);
    expect(daysBetween("2026-10-05", "2026-10-01")).toBe(-4);
  });
});
