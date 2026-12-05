// A file uploaded under the wrong report: refused with the report it is, never read as the wrong platform.
// The Imports form starts on eBay, so a seller's first Poshmark or Cash App file often goes in as "eBay".
import { describe, expect, it } from "vitest";
import cashappCsv from "../fixtures/cashapp-report.csv?raw";
import poshCsv from "../fixtures/poshmark-my-sales-report.csv?raw";
import vintedCsv from "../fixtures/vinted-sales-sheet.csv?raw";
import { api, json, setupTenant } from "./helpers";

type Err = {
  error: {
    message: string;
    details: { suggestedReport?: string; suggestedLabel?: string; missing?: unknown } | unknown[];
  };
};

const upload = (
  t: Awaited<ReturnType<typeof setupTenant>>,
  report: string,
  csv: string,
  extra: Record<string, unknown> = {},
) =>
  api(`/api/orgs/${t.orgId}/imports`, {
    method: "POST",
    as: t.userId,
    json: { report, fileName: "report.csv", csv, ...extra },
  });

const batches = async (t: Awaited<ReturnType<typeof setupTenant>>) =>
  (await json<{ items: unknown[] }>(await api(`/api/orgs/${t.orgId}/imports`, { as: t.userId })))
    .items.length;

describe("a file uploaded under the wrong report", () => {
  it("a Poshmark file chosen as eBay is refused, naming Poshmark", async () => {
    const t = await setupTenant();
    const res = await upload(t, "ebay_transaction_report", poshCsv);
    expect(res.status).toBe(400);
    const body = await json<Err>(res);
    expect(body.error.message).toContain("“Poshmark: My Sales Report”");
    expect(body.error.message).not.toContain("a eBay");
    expect(body.error.details).toMatchObject({
      suggestedReport: "poshmark_my_sales_report",
      suggestedLabel: "Poshmark: My Sales Report",
    });
    // The suggested report imports it.
    expect((await upload(t, "poshmark_my_sales_report", poshCsv)).status).toBe(201);
  });

  it("a Cash App file chosen as eBay is not read as one eBay sale and ten charges", async () => {
    const t = await setupTenant();
    const res = await upload(t, "ebay_transaction_report", cashappCsv);
    expect(res.status).toBe(400);
    expect((await json<Err>(res)).error.details).toMatchObject({
      suggestedReport: "cashapp_activity",
    });
    expect(await batches(t)).toBe(0);
    // The seller can still say it is what they chose.
    expect(
      (await upload(t, "ebay_transaction_report", cashappCsv, { keepReport: true })).status,
    ).toBe(201);
  });

  it("a file from a marketplace not in the list points to the column-matched import", async () => {
    const t = await setupTenant();
    const res = await upload(t, "mercari_sales_report", vintedCsv);
    expect(res.status).toBe(400);
    const body = await json<Err>(res);
    expect(body.error.message).toContain("Another platform: match the columns yourself");
    expect(Array.isArray(body.error.details)).toBe(true);
  });
});
