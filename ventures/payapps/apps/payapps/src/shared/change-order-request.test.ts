// The change order request's model (red team 2026-11-29: no test imported this file, so the
// before/after contract sums printed on every request PDF had no guard of their own).
import { describe, expect, it } from "vitest";
import {
  buildChangeOrderRequest,
  type ChangeOrderRequestInput,
  changeOrderFileName,
  RFI_AS_BACKUP_KIND,
  rfiBackup,
  scheduleText,
} from "./change-order-request";

type Co = ChangeOrderRequestInput["changeOrders"][number];
const co = (id: string, status: Co["status"], amounts: number[], extra: Partial<Co> = {}): Co => ({
  id,
  number: id.toUpperCase(),
  description: `Change ${id}`,
  status,
  approvedOn: status === "approved" ? "2026-10-01" : null,
  submittedOn: null,
  scheduleDays: null,
  items: amounts.map((amountCents, i) => ({ sovLineId: i === 0 ? "l1" : "l3", amountCents })),
  ...extra,
});

const base = (over: Partial<ChangeOrderRequestInput> = {}): ChangeOrderRequestInput => ({
  contractor: { name: "Acme Electric" },
  project: {
    name: "Riverside Clinic",
    number: "J-104",
    location: null,
    gcName: "Builder Co",
    gcAddress: null,
    ownerName: null,
    contractDate: null,
    originalContractSumCents: 1_000_000,
  },
  sov: [
    { id: "l1", itemNumber: "1", description: "Rough-in", changeOrderId: null },
    { id: "l3", itemNumber: "3", description: "Added panel", changeOrderId: "co2" },
  ],
  changeOrders: [
    co("co1", "approved", [50_000]),
    co("co2", "pending", [20_000, 30_000], { scheduleDays: 3 }),
    co("co3", "pending", [7_000]),
    co("co4", "rejected", [99_000]),
    co("co5", "approved", [-10_000]),
  ],
  changeOrderId: "co2",
  today: "2026-11-29",
  ...over,
});

describe("buildChangeOrderRequest", () => {
  it("prices the lines and places the contract before and after, other pending shown not added", () => {
    const d = buildChangeOrderRequest(base());
    expect(d.lines).toEqual([
      { itemNumber: "1", description: "Rough-in", newLine: false, amountCents: 20_000 },
      { itemNumber: "3", description: "Added panel", newLine: true, amountCents: 30_000 },
    ]);
    expect(d.totalCents).toBe(50_000);
    expect(d.contract).toEqual({
      originalCents: 1_000_000,
      // co1 + co5 (a deduct); the rejected co4 and this request are left out.
      approvedChangesCents: 40_000,
      beforeCents: 1_040_000,
      afterCents: 1_090_000,
      otherPendingCents: 7_000,
      otherPendingCount: 1,
    });
    expect(d.changeOrder.scheduleDays).toBe(3);
    expect("originalContractSumCents" in d.project).toBe(false);
  });

  it("dates the request the day it was sent, else today", () => {
    expect(buildChangeOrderRequest(base()).date).toBe("2026-11-29");
    const sent = base();
    sent.changeOrders[1] = { ...(sent.changeOrders[1] as Co), submittedOn: "2026-11-20" };
    expect(buildChangeOrderRequest(sent).date).toBe("2026-11-20");
  });

  it("keeps an approved request out of its own 'approved changes'", () => {
    const d = buildChangeOrderRequest(base({ changeOrderId: "co1" }));
    expect(d.contract.approvedChangesCents).toBe(-10_000);
    expect(d.contract.beforeCents).toBe(990_000);
    expect(d.contract.afterCents).toBe(1_040_000);
    expect(d.contract.otherPendingCents).toBe(57_000);
    expect(d.contract.otherPendingCount).toBe(2);
  });

  it("marks a line whose schedule-of-values row is gone", () => {
    const d = buildChangeOrderRequest(base({ sov: [] }));
    expect(d.lines[0]).toEqual({
      itemNumber: "",
      description: "(line removed)",
      newLine: false,
      amountCents: 20_000,
    });
  });

  it("throws for a change order that is not on the job", () => {
    expect(() => buildChangeOrderRequest(base({ changeOrderId: "nope" }))).toThrow(
      "Change order not found",
    );
  });

  it("lists backup without the signed change order, then each RFI by number with its files", () => {
    const d = buildChangeOrderRequest(
      base({
        files: [
          { fileName: "quote.pdf", category: "backup" },
          { fileName: "signed.pdf", category: "signed" },
          { fileName: "site.jpg", category: "photo" },
        ],
        rfis: [
          {
            number: 12,
            subject: " Panel location ",
            answeredOn: "2026-11-02",
            answeredBy: "  ",
            answer: " Move it north. ",
            files: [{ fileName: "asi-4.pdf", category: "signed" }],
          },
          {
            number: 3,
            subject: "Conduit",
            answeredOn: null,
            answeredBy: null,
            answer: null,
            files: [],
          },
        ],
      }),
    );
    expect(d.backup).toEqual([
      { fileName: "quote.pdf", kind: "Pricing backup" },
      { fileName: "site.jpg", kind: "Photo of the condition or work" },
      { fileName: "RFI 003: Conduit", kind: `RFI 003: ${RFI_AS_BACKUP_KIND}` },
      { fileName: "RFI 012: Panel location", kind: `RFI 012: ${RFI_AS_BACKUP_KIND}` },
      { fileName: "asi-4.pdf", kind: "RFI 012: Response from the GC or design team" },
    ]);
    expect(d.rfis).toEqual([
      { label: "RFI 003", subject: "Conduit", answeredOn: null, answeredBy: null, answer: null },
      {
        label: "RFI 012",
        subject: "Panel location",
        answeredOn: "2026-11-02",
        answeredBy: null,
        answer: "Move it north.",
      },
    ]);
  });
});

describe("rfiBackup, changeOrderFileName and scheduleText", () => {
  it("puts the RFI's own PDF first", () => {
    expect(rfiBackup({ number: 7, subject: "x", files: [] })).toEqual([
      { fileName: "RFI 007: x", kind: `RFI 007: ${RFI_AS_BACKUP_KIND}` },
    ]);
  });

  it("names the file from the change order and job number, or the job name", () => {
    const d = buildChangeOrderRequest(base());
    expect(changeOrderFileName(d)).toBe("co-co2-j-104.pdf");
    const noNumber = buildChangeOrderRequest(
      base({ project: { ...base().project, number: null } }),
    );
    expect(changeOrderFileName(noNumber)).toBe("co-co2-riverside-clinic.pdf");
    // A blank number is no number (red team 2026-12-05): the job name, as on the PDF's own header.
    const blank = buildChangeOrderRequest(base({ project: { ...base().project, number: "  " } }));
    expect(changeOrderFileName(blank)).toBe("co-co2-riverside-clinic.pdf");
  });

  it("states the contract time asked for", () => {
    expect(scheduleText(null)).toBe("Contract time: not stated in this request.");
    expect(scheduleText(0)).toBe("Contract time: no change requested.");
    expect(scheduleText(1)).toBe("Contract time: an extension of 1 calendar day is requested.");
    expect(scheduleText(14)).toBe("Contract time: an extension of 14 calendar days is requested.");
  });
});
