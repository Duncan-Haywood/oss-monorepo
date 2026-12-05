import { describe, expect, it } from "vitest";
import {
  parseAuthentic,
  parseHowFound,
  parseSuspectDisposition,
  parseYesNo,
  planSuspectImport,
  suspectRefKey,
} from "./suspect-import";
import { type SuspectLike, suspectCsv } from "./suspect-parts";

const TODAY = "2026-12-05";

// The header row of the free template's Suspect items sheet (apps/cmmc-site/src/counterfeit-parts.mjs,
// SUSPECT_COLUMNS), in its order, worked-out columns included.
const TEMPLATE_HEADER = [
  "Report no.",
  "Date aware",
  "Item",
  "Supplier",
  "PO",
  "Lot / heat / date code",
  "Quantity",
  "Electronic part?",
  "How found",
  "Why suspect",
  "Quarantined where",
  "Customer or CO notified on",
  "GIDEP report on",
  "No GIDEP report because",
  "Disposition instructions from",
  "Shown authentic?",
  "Disposition",
  "Closed on",
  "Report by",
  "Check",
];
const csv = (rows: string[][]) =>
  rows
    .map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(","))
    .join("\n");
const row = (p: Partial<Record<string, string>>) => TEMPLATE_HEADER.map((h) => p[h] ?? "");

describe("cell readers", () => {
  it("reads how an item was found", () => {
    expect(parseHowFound("Receiving inspection")).toBe("receiving");
    expect(parseHowFound("GIDEP or other alert")).toBe("alert");
    expect(parseHowFound("ERAI alert")).toBe("alert");
    expect(parseHowFound("Incoming")).toBe("receiving");
    expect(parseHowFound("Notice from a supplier or customer")).toBe("notice");
    expect(parseHowFound("Cert review")).toBe("records");
    expect(parseHowFound("Other")).toBe("other");
    expect(parseHowFound("Tuesday")).toBeNull();
    expect(parseHowFound("")).toBeNull();
  });

  it("reads authenticity, a disposition and yes/no without guessing", () => {
    expect(parseAuthentic("")).toBe("pending");
    expect(parseAuthentic("Yes")).toBe("yes");
    expect(parseAuthentic("Counterfeit")).toBe("no");
    expect(parseAuthentic("maybe")).toBeNull();
    expect(parseSuspectDisposition("Returned to supplier")).toBe("returned");
    expect(parseSuspectDisposition("RTV 2231")).toBe("returned");
    expect(parseSuspectDisposition("Scrapped")).toBe("destroyed");
    expect(parseSuspectDisposition("Handed to the Government")).toBe("government");
    expect(parseSuspectDisposition("Used (shown authentic)")).toBe("used");
    expect(parseSuspectDisposition("On hold")).toBe("held");
    expect(parseSuspectDisposition("MRB")).toBeNull();
    expect(parseYesNo("Yes")).toBe(true);
    expect(parseYesNo("")).toBe(false);
    expect(parseYesNo("perhaps")).toBeNull();
    expect(suspectRefKey(" cf-001 ")).toBe(suspectRefKey("CF 001"));
  });
});

describe("planSuspectImport", () => {
  it("reads the free template's Suspect items sheet, skipping its empty formula rows", () => {
    const plan = planSuspectImport(
      csv([
        TEMPLATE_HEADER,
        row({
          "Report no.": "CF-001",
          "Date aware": "2026-11-20",
          Item: "17-4 PH bar 1 in",
          Supplier: "Broker Co",
          PO: "PO-4411",
          "Lot / heat / date code": "H8812 (cert says H8821)",
          Quantity: "12 ft",
          "Electronic part?": "No",
          "How found": "Receiving inspection",
          "Why suspect": "Heat number does not match the mill cert",
          "Quarantined where": "MRB cage",
          "Customer or CO notified on": "2026-11-22",
          "Shown authentic?": "Pending",
          Disposition: "Held",
          "Report by": "2027-01-19",
          Check: "Notice and GIDEP report still to send",
        }),
        row({ "Report by": "", Check: "" }),
        row({ "Report by": "", Check: "" }),
      ]),
      TODAY,
    );
    expect(plan.issues).toEqual([]);
    expect(plan.columns.why).toBe("Why suspect");
    expect(plan.columns.gidepOn).toBe("GIDEP report on");
    expect(plan.columns.noGidepReason).toBe("No GIDEP report because");
    expect(plan.columns.instructions).toBe("Disposition instructions from");
    expect(plan.columns.disposition).toBe("Disposition");
    expect(plan.columns.notes).toBeNull();
    expect(plan.rows).toHaveLength(1);
    expect(plan.rows[0]).toMatchObject({
      line: 2,
      ref: "CF-001",
      howFoundFrom: "file",
      fields: {
        awareOn: "2026-11-20",
        item: "17-4 PH bar 1 in",
        poRef: "PO-4411",
        quantity: "12 ft",
        electronic: false,
        howFound: "receiving",
        quarantine: "MRB cage",
        notifiedOn: "2026-11-22",
        gidepOn: null,
        authentic: "pending",
        disposition: "held",
        closedOn: null,
      },
    });
  });

  it("reads the register's own export back to the same fields", () => {
    const items: SuspectLike[] = [
      {
        id: "a",
        ref: "CF-002",
        awareOn: "2026-10-01",
        item: "=SUM(A1) resistor",
        supplier: "Parts, Inc.",
        poRef: "",
        lot: "D/C 2231",
        quantity: "500",
        electronic: true,
        howFound: "alert",
        why: "GIDEP alert on this date code\nsecond line",
        quarantine: "Cage 2",
        notifiedOn: "2026-10-10",
        gidepOn: null,
        noGidepReason: "Supplier reported it",
        instructions: "CO letter 10/20",
        authentic: "no",
        disposition: "government",
        closedOn: "2026-11-01",
        notes: "kept the photos",
      },
    ];
    const plan = planSuspectImport(suspectCsv(items, TODAY), TODAY);
    expect(plan.issues).toEqual([]);
    const { id: _id, ref, ...fields } = items[0] as SuspectLike;
    expect(plan.rows[0]?.ref).toBe(ref);
    expect(plan.rows[0]?.fields).toEqual(fields);
  });

  it("leaves out rows missing what the form needs, and says why", () => {
    const plan = planSuspectImport(
      csv([
        TEMPLATE_HEADER,
        row({ "Report no.": "CF-001", Item: "bolt", "Why suspect": "marks" }),
        row({
          "Report no.": "CF-002",
          "Date aware": "2026-12-30",
          Item: "bolt",
          "Why suspect": "x",
        }),
        row({ "Report no.": "CF-003", "Date aware": "2026-11-01", "Why suspect": "x" }),
        row({ "Report no.": "CF-004", "Date aware": "2026-11-01", Item: "nut" }),
        row({
          "Report no.": "CF-005",
          "Date aware": "2026-11-01",
          Item: "nut",
          "Why suspect": "x",
        }),
        row({
          "Report no.": "cf 005",
          "Date aware": "2026-11-02",
          Item: "nut",
          "Why suspect": "y",
        }),
      ]),
      TODAY,
    );
    expect(plan.rows.map((r) => r.ref)).toEqual(["CF-005"]);
    const text = plan.issues.map((i) => `${i.line}: ${i.message}`).join("\n");
    expect(text).toContain("2: CF-001: no date aware");
    expect(text).toContain("3: CF-002: no date aware on or before today (2026-12-30)");
    expect(text).toContain("4: CF-003: no item");
    expect(text).toContain("5: CF-004: no reason it is suspect");
    expect(text).toContain("7: cf 005: same report number as line 6");
  });

  it("never records a step nobody can vouch for", () => {
    const plan = planSuspectImport(
      csv([
        TEMPLATE_HEADER,
        row({
          "Date aware": "2026-11-10",
          Item: "IC 74HC00",
          "Why suspect": "blacktopped",
          "Customer or CO notified on": "2026-11-01",
          "GIDEP report on": "2026-12-25",
          Disposition: "Used",
          "Shown authentic?": "Pending",
          "Closed on": "2026-11-30",
          "How found": "Tuesday",
          "Electronic part?": "Y",
        }),
      ]),
      TODAY,
    );
    const r = plan.rows[0];
    expect(r?.ref).toBe("");
    expect(r?.howFoundFrom).toBe("default");
    expect(r?.fields).toMatchObject({
      notifiedOn: null,
      gidepOn: null,
      disposition: null,
      closedOn: null,
      howFound: "other",
      electronic: true,
    });
    expect(r?.fields.notes).toContain("Disposition in the imported file: Used");
    expect(r?.fields.notes).toContain("Closed in the imported file on 2026-11-30");
    expect(r?.fields.notes).toContain("How found in the imported file: Tuesday");
    const text = plan.issues.map((i) => i.message).join("\n");
    expect(text).toContain("before the date aware");
    expect(text).toContain("in the future");
    expect(text).toContain("not shown authentic");
  });

  it("reads a shop's own sheet with other headers and day-first dates", () => {
    const plan = planSuspectImport(
      csv([
        ["Suspect parts log 2026"],
        ["No", "Date found", "Part number", "Vendor", "Heat", "Qty", "Reason", "Location", "Notes"],
        ["7", "31/10/2026", "AN960-416", "Surplus Air", "L44", "200", "Wrong plating", "Cage", "a"],
      ]),
      TODAY,
    );
    expect(plan.dates.order).toBe("dmy");
    expect(plan.rows[0]).toMatchObject({
      ref: "7",
      fields: { awareOn: "2026-10-31", item: "AN960-416", supplier: "Surplus Air", lot: "L44" },
    });
    expect(plan.issues.map((i) => i.message).join(" ")).toContain('Add a "How found" column');
  });

  it("names the header it needs when it finds none", () => {
    const plan = planSuspectImport("a,b\n1,2\n", TODAY);
    expect(plan.rows).toEqual([]);
    expect(plan.issues[0]?.message).toContain('"Date aware" and "Item"');
  });
});
