import { describe, expect, it } from "vitest";
import { allocateJointShare, matchVendor, suggestBills, vendorKey } from "./joint-share";
import { formatCents } from "./money";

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
});

describe("suggestBills", () => {
  it("ticks the oldest bills until they cover the share", () => {
    expect(suggestBills(400_000, bills)).toEqual(["10"]);
    expect(suggestBills(600_000, bills)).toEqual(["10", "12"]);
    expect(suggestBills(5_000_000, bills)).toEqual(["10", "12", "14"]);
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
});
