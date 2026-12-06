// GET /reports/pnl.csv: the Profit & loss page as a monthly statement, equal to the JSON report, per shop.
import { parseCsv } from "@shared/csv";
import { describe, expect, it } from "vitest";
import { api, json, setupTenant } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;
const path = (t: Tenant, p: string) => `/api/orgs/${t.orgId}${p}`;
const range = "from=2026-01-01&to=2026-12-31";
const line = (r: string[][], name: string) => r.find((x) => x[0] === name) ?? [];

describe("P&L CSV download", () => {
  it("totals to the JSON report and is the shop's own", async () => {
    const t = await setupTenant();
    for (const s of [
      {
        date: "2026-05-02",
        title: "Oak side table",
        itemCents: 8000,
        salesTaxCents: 640,
        paymentFeeCents: 0,
      },
      {
        date: "2026-07-11",
        title: "Brass lamp",
        itemCents: 4500,
        salesTaxCents: 0,
        paymentFeeCents: 160,
      },
    ]) {
      expect((await api(path(t, "/sales"), { method: "POST", as: t.userId, json: s })).status).toBe(
        201,
      );
    }
    await api(path(t, "/expenses"), {
      method: "POST",
      as: t.userId,
      json: { date: "2026-06-01", category: "supplies", amountCents: 1299, vendor: "Uline" },
    });
    const pnl = await json<{ total: { revenueCents: number; netProfitCents: number } }>(
      await api(path(t, `/reports/pnl?${range}`), { as: t.userId }),
    );
    const res = await api(path(t, `/reports/pnl.csv?${range}`), { as: t.userId });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/csv");
    expect(res.headers.get("content-disposition")).toContain(
      "profit-and-loss-2026-01-01-to-2026-12-31.csv",
    );
    const r = parseCsv(await res.text());
    const header = r.find((x) => x[0] === "" && x.at(-1) === "Total") ?? [];
    expect(header.slice(1, 3)).toEqual(["2026-01", "2026-02"]);
    expect(header.length).toBe(14);
    expect(Math.round(Number(line(r, "Revenue").at(-1)) * 100)).toBe(pnl.total.revenueCents);
    expect(Math.round(Number(line(r, "Net profit").at(-1)) * 100)).toBe(pnl.total.netProfitCents);
    expect(line(r, "Other expenses")[6]).toBe("-12.99");
    expect(line(r, "Collected by you (yours to file)").at(-1)).toBe("6.40");

    expect(
      (await api(path(t, "/reports/pnl.csv?from=2026-12-31&to=2026-01-01"), { as: t.userId }))
        .status,
    ).toBe(400);
    const other = await setupTenant();
    expect((await api(path(t, `/reports/pnl.csv?${range}`), { as: other.userId })).status).toBe(
      404,
    );
  });
});
