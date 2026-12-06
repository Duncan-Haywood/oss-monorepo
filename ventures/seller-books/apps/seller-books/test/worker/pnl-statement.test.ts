// The P&L statement downloads: the CSV's total column matches the Profit & loss page's figures, the PDF carries
// the shop's name, ranges over five years and reversed ranges are refused, and another shop's member gets 404.
import { parseCsv } from "@shared/csv";
import { describe, expect, it } from "vitest";
import { api, json, setupTenant } from "./helpers";

describe("P&L statement downloads", () => {
  it("CSV and PDF match the P&L report for the range", async () => {
    const { userId, orgId } = await setupTenant();
    await api(`/api/orgs/${orgId}`, { method: "PATCH", as: userId, json: { name: "Attic Finds" } });
    await api(`/api/orgs/${orgId}/sales`, {
      method: "POST",
      as: userId,
      json: { date: "2026-03-14", title: "Brass bell", itemCents: 4500 },
    });
    await api(`/api/orgs/${orgId}/expenses`, {
      method: "POST",
      as: userId,
      json: { date: "2026-05-05", category: "supplies", amountCents: 1299, vendor: "Uline" },
    });
    const range = "from=2026-01-01&to=2026-06-30";
    const pnl = await json<{ total: { revenueCents: number; netProfitCents: number } }>(
      await api(`/api/orgs/${orgId}/reports/pnl?${range}`, { as: userId }),
    );
    const csv = await api(`/api/orgs/${orgId}/reports/pnl-statement.csv?${range}`, { as: userId });
    expect(csv.status).toBe(200);
    expect(csv.headers.get("Content-Disposition")).toBe(
      "attachment; filename=profit-and-loss-2026-01-01-to-2026-06-30.csv",
    );
    const rows = parseCsv(await csv.text());
    expect(rows[1]?.[0]).toBe("Attic Finds");
    expect(rows[4]).toEqual([
      "",
      "Jan 2026",
      "Feb 2026",
      "Mar 2026",
      "Apr 2026",
      "May 2026",
      "Jun 2026",
      "Total",
    ]);
    const line = (label: string) => rows.find((r) => r[0] === label) ?? [];
    expect(line("Net sales").at(-1)).toBe((pnl.total.revenueCents / 100).toFixed(2));
    expect(line("Net profit (loss)").at(-1)).toBe((pnl.total.netProfitCents / 100).toFixed(2));
    expect(line("Net sales")[3]).toBe("45.00");
    expect(line("Expenses and platform subscriptions")[5]).toBe("12.99");

    const pdf = await api(`/api/orgs/${orgId}/reports/pnl-statement.pdf?${range}`, { as: userId });
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get("Content-Type")).toBe("application/pdf");
    const body = await pdf.text();
    expect(body.startsWith("%PDF-1.4")).toBe(true);
    expect(body).toContain("Attic Finds");
    expect(body).toContain("$45.00");
  });

  it("refuses a reversed range or one over five years", async () => {
    const { userId, orgId } = await setupTenant();
    for (const range of ["from=2026-06-01&to=2026-01-01", "from=2020-01-01&to=2025-01-31"]) {
      for (const ext of ["csv", "pdf"]) {
        const res = await api(`/api/orgs/${orgId}/reports/pnl-statement.${ext}?${range}`, {
          as: userId,
        });
        expect(res.status, `${ext} ${range}`).toBe(400);
      }
    }
    const five = await api(
      `/api/orgs/${orgId}/reports/pnl-statement.csv?from=2021-01-01&to=2025-12-31`,
      { as: userId },
    );
    expect(five.status).toBe(200);
  });

  it("is invisible to another shop", async () => {
    const a = await setupTenant();
    const b = await setupTenant();
    for (const ext of ["csv", "pdf"]) {
      const path = `/api/orgs/${a.orgId}/reports/pnl-statement.${ext}?from=2026-01-01&to=2026-12-31`;
      expect((await api(path, { as: b.userId })).status).toBe(404);
    }
  });
});
