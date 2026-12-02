// A finished year with December orders but no January report: the worksheet asks for January's report, and
// stops once a row dated after December 31 from that platform is in the books.
import { describe, expect, it } from "vitest";
import ebayCsv from "../fixtures/ebay-transaction-report.csv?raw";
import { api, json, setupTenant } from "./helpers";

const header = ebayCsv
  .split("\n")
  .find((l) => l.startsWith('"Transaction creation date"')) as string;
const report = (start: string, end: string, rows: string[]) =>
  ['"Transaction report"', `"Start date: ${start}","End date: ${end}"`, "", header, ...rows].join(
    "\n",
  );

describe("January's report before you file", () => {
  it("is asked for while a platform's rows stop at December 31, and not after", async () => {
    const t = await setupTenant();
    const p = (s: string) => `/api/orgs/${t.orgId}${s}`;
    const imp = (csv: string, fileName: string) =>
      api(p("/imports"), {
        method: "POST",
        as: t.userId,
        json: { report: "ebay_transaction_report", fileName, csv },
      });
    await api(p("/inventory/items"), {
      method: "POST",
      as: t.userId,
      json: { title: "Leather boots", acquiredDate: "2025-02-01", costCents: 2200 },
    });
    // 2025 is over whenever this test runs (the check is off while the year is running).
    const dec = report("Dec 1, 2025", "Dec 31, 2025", [
      '"Dec 30, 2025","Order","05-55555-88888","555555555557-0","buyer_two","B Buyer","Reno","NV","89501","US","81.24","USD","--","--","--","--","--","555555555557","T-2003","Leather boots","","1","85.00","9.00","--","0.00","-0.40","-12.36","--","--","--","--","94.00","USD","--","--","--"',
    ]);
    expect((await imp(dec, "ebay-dec.csv")).status).toBe(201);
    const ws = async () =>
      json<{ warnings: string[] }>(await api(p("/reports/schedule-c?year=2025"), { as: t.userId }));
    let w = (await ws()).warnings.join(" ");
    expect(w).toMatch(
      /Your eBay rows stop on December 30, 2025, and 1 order on eBay is from December 2025\./,
    );
    expect(w).toMatch(/Import eBay's report for January 2026 before you file\./);
    // The order also reads as a sale with no item, the case the warning is about.
    expect(w).toMatch(/no stock item linked/);

    const jan = report("Jan 1, 2026", "Jan 31, 2026", [
      '"Jan 2, 2026","Refund","05-55555-88888","555555555557-0","buyer_two","B Buyer","Reno","NV","89501","US","-81.24","USD","--","--","--","--","--","555555555557","T-2003","Leather boots","","1","--","--","--","0.00","0.40","12.36","--","--","--","--","-94.00","USD","--","--","Order cancelled"',
    ]);
    expect((await imp(jan, "ebay-jan.csv")).status).toBe(201);
    w = (await ws()).warnings.join(" ");
    expect(w).not.toMatch(/January 2026 before you file/);
    expect(w).not.toMatch(/no stock item linked/);
  });
});
