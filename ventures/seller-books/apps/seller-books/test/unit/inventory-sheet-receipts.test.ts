// Sourcing sheet: the receipt column (inventory-sheet.ts) and where each named file goes (receiptPlan in
// inventory-store.ts).
import { receiptBaseName, receiptKey } from "@shared/receipts";
import { parseInventorySheet, readReceiptCell } from "@worker/services/importers/inventory-sheet";
import { receiptPlan } from "@worker/services/importers/inventory-store";
import { describe, expect, it } from "vitest";

describe("receipt cell", () => {
  it("reads file names, without their folder, split on ; | and line breaks", () => {
    expect(readReceiptCell("IMG_2041.JPG").names).toEqual(["IMG_2041.JPG"]);
    expect(readReceiptCell("Receipts/2026/estate.pdf; card slip.png").names).toEqual([
      "estate.pdf",
      "card slip.png",
    ]);
    expect(readReceiptCell("C:\\Users\\me\\Pictures\\haul.heic").names).toEqual(["haul.heic"]);
    expect(readReceiptCell("a.jpg|b.jpg\nA.JPG").names).toEqual(["a.jpg", "b.jpg"]);
  });

  it("splits on commas only when every part is a file name", () => {
    expect(readReceiptCell("a.jpg, b.pdf").names).toEqual(["a.jpg", "b.pdf"]);
    expect(readReceiptCell("Smith, J receipt.pdf").names).toEqual(["Smith, J receipt.pdf"]);
  });

  it("takes nothing from a link, a yes or a receipt number, and says which", () => {
    expect(readReceiptCell("https://photos.example/IMG_1.jpg")).toEqual({
      names: [],
      link: true,
      other: false,
    });
    expect(readReceiptCell("yes")).toEqual({ names: [], link: false, other: true });
    expect(readReceiptCell("#10442")).toEqual({ names: [], link: false, other: true });
    expect(readReceiptCell("")).toEqual({ names: [], link: false, other: false });
  });

  it("matches a chosen file by its own name, ignoring case and folder", () => {
    expect(receiptKey("Receipts/IMG_1.JPG")).toBe(receiptKey("img_1.jpg"));
    expect(receiptBaseName("  a/b\\c.pdf ")).toBe("c.pdf");
  });
});

describe("sourcing sheet: receipts", () => {
  const sheet = [
    "Item,SKU,Qty,Cost,Date Bought,Lot,Receipt",
    "Wool coat,COAT-1,1,40.00,2026-02-07,Goodwill bin,bin-0207.jpg",
    "Shirt,SHIRT-1,3,,2026-02-07,Goodwill bin,bin-0207.JPG; bin-slip.png",
    "Pyrex bowl,PYREX-1,2,6.00,2026-02-08,,pyrex.pdf",
    "Lamp,LAMP-1,1,5.00,2026-02-09,,yes",
    "Mug,MUG-1,1,1.00,2026-02-09,,https://drive.example/mug.jpg",
    "Plate,PLATE-1,1,1.00,2026-02-09,,",
  ].join("\n");

  it("puts a lot's files on the lot once each, and a row's on its first item", () => {
    const r = parseInventorySheet(sheet);
    expect(r.matched.receipt).toBe("Receipt");
    expect(r.lots).toHaveLength(1);
    expect(r.lots[0]?.receipts).toEqual(["bin-0207.jpg", "bin-slip.png"]);
    // Lot items carry none of their own: the lot's receipt covers them.
    expect(r.items.filter((i) => i.lot != null).every((i) => i.receipts.length === 0)).toBe(true);
    const pyrex = r.items.filter((i) => i.sku === "PYREX-1");
    expect(pyrex.map((i) => i.receipts)).toEqual([["pyrex.pdf"], []]);
    expect(r.items.find((i) => i.sku === "LAMP-1")?.receipts).toEqual([]);
    const w = r.warnings.join(" ");
    expect(w).toMatch(/1 row's receipt is a link, which are not fetched/);
    expect(w).toMatch(/1 row's receipt column has no file name ending in \.pdf/);
  });

  it("keeps at most five receipts on a lot and says so", () => {
    const rows = ["Item,Cost,Date Bought,Lot,Receipt"];
    for (let k = 1; k <= 7; k++) rows.push(`Item ${k},1,2026-03-01,Pallet,p${k}.jpg`);
    const r = parseInventorySheet(rows.join("\n"));
    expect(r.lots[0]?.receipts).toEqual(["p1.jpg", "p2.jpg", "p3.jpg", "p4.jpg", "p5.jpg"]);
    expect(r.warnings.join(" ")).toMatch(/names 7 receipt files; a lot keeps up to 5/);
  });

  it("plans each file once, on the first purchase that names it", () => {
    const r = parseInventorySheet(
      [
        "Item,Cost,Date Bought,Lot,Receipt",
        "Coat,4,2026-03-01,Bin A,haul.jpg",
        "Vase,2,2026-03-01,,haul.jpg",
        "Lamp,3,2026-03-02,,lamp.jpg",
        "Clock,3,2026-03-02,,lamp.jpg",
      ].join("\n"),
    );
    const items = r.items
      .filter((i) => i.lot == null && i.receipts.length > 0)
      .map((item, k) => ({ item, id: `itm_${k}` }));
    const plan = receiptPlan(
      r.lots.map((l) => ({ ...l, id: "lot_1" })),
      items,
    );
    expect(plan.receipts).toEqual([
      {
        fileName: "haul.jpg",
        purchase: 'lot "Bin A" (2026-03-01)',
        attach: true,
        target: { kind: "lot", id: "lot_1" },
      },
      {
        fileName: "lamp.jpg",
        purchase: '"Lamp", line 4',
        attach: true,
        target: { kind: "item", id: "itm_1" },
      },
    ]);
    expect(plan.shared).toEqual([
      { fileName: "haul.jpg", purchases: 2 },
      { fileName: "lamp.jpg", purchases: 2 },
    ]);
  });

  it("marks a file on a purchase already in the books as not attached", () => {
    const r = parseInventorySheet("Item,Cost,Date Bought,Receipt\nCoat,4,2026-03-01,coat.jpg\n");
    const plan = receiptPlan([], [{ item: r.items[0] as never, id: null }]);
    expect(plan.receipts[0]).toMatchObject({ fileName: "coat.jpg", attach: false, target: null });
  });
});
