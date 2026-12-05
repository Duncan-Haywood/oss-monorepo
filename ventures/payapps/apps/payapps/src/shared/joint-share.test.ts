import { describe, expect, it } from "vitest";
import { allocateJointShare, matchVendor, suggestBills, vendorKey } from "./joint-share";
import { formatCents } from "./money";
import { vendorKey as appVendorKey } from "./sub-certificates";

const bills = [
  { id: "12", balanceCents: 300_000, txnDate: "2026-10-20", docNumber: "INV-2" },
  { id: "10", balanceCents: 500_000, txnDate: "2026-09-01", docNumber: "INV-1" },
  { id: "14", balanceCents: 900_000, txnDate: "2026-11-02", docNumber: "INV-3" },
];

describe("matchVendor", () => {
  it("matches the name on the check ignoring case, punctuation and company suffixes", () => {
    const vendors = [
      { id: "1", displayName: "ABC Supply Co., Inc." },
      { id: "2", displayName: "Rexel" },
    ];
    expect(matchVendor("abc supply", vendors)?.id).toBe("1");
    expect(matchVendor("REXEL, LLC", vendors)?.id).toBe("2");
    expect(matchVendor("Graybar", vendors)).toBeNull();
    expect(vendorKey("Smith & Sons Electric Supply, L.L.C.")).toBe(
      "smith and sons electric supply",
    );
  });

  it("picks nothing when two vendors match", () => {
    const vendors = [
      { id: "1", displayName: "ABC Supply" },
      { id: "2", displayName: "ABC Supply, Inc." },
    ];
    expect(matchVendor("ABC Supply", vendors)).toBeNull();
  });

  it("uses the app's one vendor key, not a copy that can drift", () => {
    expect(vendorKey).toBe(appVendorKey);
  });

  it("strips a suffix only at the end and keeps letters outside A to Z", () => {
    // "co" inside a name is part of it; "Øst" is not "St"; "Müller" is "Muller".
    expect(matchVendor("Op Supply", [{ id: "1", displayName: "Co-Op Supply" }])).toBeNull();
    expect(matchVendor("St. Supply", [{ id: "1", displayName: "Øst Supply" }])).toBeNull();
    expect(
      matchVendor("Muller Electric", [{ id: "1", displayName: "Müller Electric, Inc." }])?.id,
    ).toBe("1");
  });
});

describe("suggestBills", () => {
  it("ticks the oldest bills until they cover the share", () => {
    expect(suggestBills(400_000, bills)).toEqual(["10"]);
    expect(suggestBills(600_000, bills)).toEqual(["10", "12"]);
    expect(suggestBills(5_000_000, bills)).toEqual(["10", "12", "14"]);
  });

  it("orders bills of one day by QuickBooks id as numbers, and skips paid ones", () => {
    const sameDay = [
      { id: "10", balanceCents: 100, txnDate: "2026-10-01" },
      { id: "9", balanceCents: 100, txnDate: "2026-10-01" },
      { id: "8", balanceCents: 0, txnDate: "2026-09-01" },
    ];
    expect(suggestBills(100, sameDay)).toEqual(["9"]);
  });
});

describe("allocateJointShare", () => {
  it("spreads the share oldest first, the last bill paid in part", () => {
    expect(allocateJointShare(600_000, bills, ["12", "10"], formatCents)).toEqual({
      ok: true,
      applyTo: [
        { billId: "10", amountCents: 500_000 },
        { billId: "12", amountCents: 100_000 },
      ],
    });
  });

  it("refuses bills that owe less than the share, a bill not needed, an unknown or repeated bill", () => {
    const short = allocateJointShare(900_000, bills, ["10", "12"], formatCents);
    expect(short).toEqual({
      ok: false,
      problem: expect.stringContaining("have $8,000.00 open; the supplier's share is $9,000.00"),
    });
    const extra = allocateJointShare(400_000, bills, ["10", "14"], formatCents);
    expect(extra.ok).toBe(false);
    expect(!extra.ok && extra.problem).toContain("INV-3 is not needed");
    expect(allocateJointShare(100, bills, ["99"], formatCents).ok).toBe(false);
    expect(allocateJointShare(100, bills, ["10", "10"], formatCents).ok).toBe(false);
    expect(allocateJointShare(100, bills, [], formatCents).ok).toBe(false);
    expect(allocateJointShare(0, bills, ["10"], formatCents).ok).toBe(false);
  });

  it("refuses a share that is not a whole number of cents, and takes a one-cent share", () => {
    expect(allocateJointShare(Number.NaN, bills, ["10"], formatCents).ok).toBe(false);
    expect(allocateJointShare(12.5, bills, ["10"], formatCents).ok).toBe(false);
    expect(allocateJointShare(1, bills, ["10"], formatCents)).toEqual({
      ok: true,
      applyTo: [{ billId: "10", amountCents: 1 }],
    });
  });

  it("refuses a picked bill that QuickBooks shows as paid", () => {
    const paid = [
      ...bills,
      { id: "11", balanceCents: 0, txnDate: "2026-08-01", docNumber: "INV-0" },
    ];
    const r = allocateJointShare(100, paid, ["11", "10"], formatCents);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.problem).toContain("no longer open");
  });
});
