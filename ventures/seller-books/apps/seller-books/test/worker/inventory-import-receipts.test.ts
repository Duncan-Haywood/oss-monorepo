// A sourcing sheet's receipt column end to end in the worker (sourcing-row-receipt): the preview names the
// files and where they would go, the import returns the new lot's and item's ids, uploading to those ids
// covers every purchase in the year's proof, and a re-import attaches nothing to what is already in the
// books.
import { describe, expect, it } from "vitest";
import { api, json, setupTenant } from "./helpers";

const enc = new TextEncoder();
const pdf = (text: string) => enc.encode(`%PDF-1.4\n% ${text}\n%%EOF\n`);

type Plan = {
  fileName: string;
  purchase: string;
  attach: boolean;
  target: { kind: "lot" | "item"; id: string } | null;
};
type Summary = { itemsCreated: number; receipts: Plan[]; warnings: string[] };

const SHEET = [
  "Item,SKU,Qty,Cost,Date Bought,Lot,Receipt",
  "Wool coat,COAT-1,1,30.00,2026-03-04,Estate sale,estate-0304.pdf",
  "Lamp,LAMP-1,1,,2026-03-04,Estate sale,",
  "Pyrex bowl,PYREX-1,2,6.00,2026-03-05,,Receipts/pyrex.PDF",
  "Mug,MUG-1,1,1.00,2026-03-06,,",
].join("\n");

const importSheet = (as: string, orgId: string, dryRun?: boolean) =>
  api(`/api/orgs/${orgId}/inventory/items/import`, {
    method: "POST",
    as,
    json: { fileName: "sourcing.csv", csv: SHEET, dryRun },
  });

describe("sourcing sheet receipts", () => {
  it("plans each named file onto its new lot or item, and the uploads cover them", async () => {
    const { userId, orgId } = await setupTenant();

    const preview = await json<Summary>(await importSheet(userId, orgId, true));
    expect(preview.receipts).toEqual([
      {
        fileName: "estate-0304.pdf",
        purchase: 'lot "Estate sale" (2026-03-04)',
        attach: true,
        target: null,
      },
      { fileName: "pyrex.PDF", purchase: '"Pyrex bowl", line 4', attach: true, target: null },
    ]);

    const done = await json<Summary>(await importSheet(userId, orgId));
    expect(done.itemsCreated).toBe(5);
    const [lotPlan, itemPlan] = done.receipts;
    expect(lotPlan?.target?.kind).toBe("lot");
    expect(itemPlan?.target?.kind).toBe("item");

    for (const r of done.receipts) {
      if (!r.target) throw new Error("no target");
      const res = await api(
        `/api/orgs/${orgId}/inventory/${r.target.kind}s/${r.target.id}/receipts?name=${encodeURIComponent(r.fileName)}`,
        {
          method: "POST",
          as: userId,
          headers: { "Content-Type": "application/octet-stream" },
          body: pdf(r.fileName),
        },
      );
      expect(res.status).toBe(201);
    }

    const items = await json<{
      items: { id: string; sku: string | null; receiptCount: number; lotReceiptCount: number }[];
    }>(await api(`/api/orgs/${orgId}/inventory/items`, { as: userId }));
    const pyrex = items.items.filter((i) => i.sku === "PYREX-1");
    // The row's receipt is on one of its two copies; the lot's covers both of its items.
    expect(pyrex.map((i) => i.receiptCount).sort()).toEqual([0, 1]);
    expect(pyrex.find((i) => i.receiptCount === 1)?.id).toBe(itemPlan?.target?.id);
    for (const sku of ["COAT-1", "LAMP-1"])
      expect(items.items.find((i) => i.sku === sku)?.lotReceiptCount).toBe(1);

    const proof = await json<{ items: number; covered: number; missing: number }>(
      await api(`/api/orgs/${orgId}/inventory/receipts/proof?year=2026`, { as: userId }),
    );
    expect(proof).toMatchObject({ items: 5, covered: 3, missing: 2 });

    // The same sheet again: nothing new, so nothing to attach.
    const again = await json<Summary>(await importSheet(userId, orgId));
    expect(again.itemsCreated).toBe(0);
    expect(again.receipts.every((r) => !r.attach && r.target == null)).toBe(true);
  });
});
