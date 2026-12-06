import { describe, expect, it } from "vitest";
import {
  type RelatedNcrLike,
  type RelatedReceiptLike,
  relatedLine,
  suspectRelated,
} from "./suspect-related";

const receipt = (over: Partial<RelatedReceiptLike> = {}): RelatedReceiptLike => ({
  id: "r1",
  supplierName: "Acme Metals",
  poRef: "PO-1001",
  item: "6061 bar",
  receivedOn: "2026-11-02",
  quantity: 20,
  rejectedQty: 0,
  ncrRef: "",
  ...over,
});

const ncr = (over: Partial<RelatedNcrLike> = {}): RelatedNcrLike => ({
  id: "n1",
  ref: "NCR-004",
  foundOn: "2026-11-03",
  supplier: "Acme Metals",
  partNumber: "",
  jobRef: "",
  description: "Heat number does not match cert",
  closedOn: null,
  ...over,
});

const suspect = { supplier: "Acme Metals", poRef: "PO-1001", lot: "H7781" };

describe("suspectRelated", () => {
  it("matches receipts on the same PO and supplier, ignoring case and spaces", () => {
    const r = suspectRelated(
      suspect,
      [
        receipt({ id: "a", poRef: " po-1001 ", supplierName: "ACME  metals" }),
        receipt({ id: "b", poRef: "PO-1002" }),
        receipt({ id: "c", supplierName: "Other Co" }),
      ],
      [],
    );
    expect(r.receipts.map((x) => x.id)).toEqual(["a"]);
  });

  it("matches on PO alone when the suspect row names no supplier", () => {
    const r = suspectRelated(
      { ...suspect, supplier: "" },
      [receipt({ supplierName: "Other Co" })],
      [],
    );
    expect(r.receipts).toHaveLength(1);
  });

  it("matches no receipt when the suspect row has no PO", () => {
    const r = suspectRelated({ ...suspect, poRef: "" }, [receipt({ poRef: "" })], []);
    expect(r.receipts).toEqual([]);
  });

  it("flags accepted receipts and rejections with no NCR", () => {
    const r = suspectRelated(
      suspect,
      [
        receipt({ id: "acc", receivedOn: "2026-11-01" }),
        receipt({ id: "rej", rejectedQty: 3, receivedOn: "2026-11-02" }),
        receipt({ id: "ok", rejectedQty: 3, ncrRef: "NCR-009", receivedOn: "2026-11-03" }),
      ],
      [],
    );
    expect(r.receipts.map((x) => [x.id, x.followUp])).toEqual([
      ["acc", "accepted"],
      ["rej", "rejectedNoNcr"],
      ["ok", null],
    ]);
    expect(r.followUps).toBe(2);
  });

  it("lists the NCR a matched receipt names, open or closed", () => {
    const r = suspectRelated(
      { ...suspect, lot: "" },
      [receipt({ rejectedQty: 2, ncrRef: "ncr-004" })],
      [ncr({ description: "nothing about the lot" }), ncr({ id: "n2", ref: "NCR-005" })],
    );
    expect(r.ncrs).toEqual([
      {
        id: "n1",
        ref: "NCR-004",
        foundOn: "2026-11-03",
        partNumber: "",
        open: true,
        via: "receipt",
      },
    ]);
    expect(r.followUps).toBe(1);
  });

  it("lists NCRs that mention the lot from the same or a blank supplier", () => {
    const r = suspectRelated(
      suspect,
      [],
      [
        ncr({ id: "a", ref: "NCR-001", description: "Lot h7781 cracked" }),
        ncr({ id: "b", ref: "NCR-002", supplier: "", jobRef: "J-12 / H7781" }),
        ncr({ id: "c", ref: "NCR-003", supplier: "Other Co", description: "H7781" }),
        ncr({ id: "d", ref: "NCR-006", description: "unrelated", closedOn: "2026-11-10" }),
      ],
    );
    expect(r.ncrs.map((n) => [n.ref, n.via])).toEqual([
      ["NCR-001", "lot"],
      ["NCR-002", "lot"],
    ]);
  });

  it("does not match a lot shorter than three characters", () => {
    const r = suspectRelated(
      { ...suspect, lot: "A2" },
      [],
      [ncr({ description: "A2 tool steel" })],
    );
    expect(r.ncrs).toEqual([]);
  });
});

describe("relatedLine", () => {
  it("says nothing when nothing matched", () => {
    expect(relatedLine({ receipts: [], ncrs: [], followUps: 0 })).toBe("");
  });

  it("summarises receipts and NCRs", () => {
    const r = suspectRelated(
      suspect,
      [
        receipt({ id: "a" }),
        receipt({ id: "b", rejectedQty: 1 }),
        receipt({ id: "c", rejectedQty: 1, ncrRef: "NCR-004" }),
      ],
      [ncr(), ncr({ id: "n2", ref: "NCR-007", description: "H7781", closedOn: "2026-11-20" })],
    );
    expect(relatedLine(r)).toBe(
      "3 receipts on this PO (1 accepted in full, 1 rejected with no NCR); NCR-004 open; NCR-007 closed",
    );
  });
});
