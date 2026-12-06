// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { OrgInfo } from "../lib/types";
import { ReceiptsCard, type ReceiptsResponse, ReviewHistoryList } from "./Receipts";

const info = (quality: boolean, role: OrgInfo["role"] = "owner"): OrgInfo =>
  ({
    org: { id: "org_1", name: "Acme" },
    role,
    profile: { targetLevel: 2 },
    plan: { key: quality ? "quality" : "level2", name: "Plan", level2: true, quality },
  }) as unknown as OrgInfo;

const response: ReceiptsResponse = {
  today: "2026-11-26",
  window: { from: "2025-11-27", to: "2026-11-26" },
  total: 1,
  items: [
    {
      id: "rcv_1",
      supplierId: "sup_1",
      supplierName: "Acme Anodizing",
      poRef: "PO 1042",
      item: "Anodize on 7731-02",
      dueOn: "2026-11-20",
      receivedOn: "2026-11-23",
      quantity: 40,
      rejectedQty: 2,
      ncrRef: "",
      notes: "",
    },
  ],
  performance: [
    {
      supplierId: "sup_1",
      receipts: 1,
      withDue: 1,
      onTime: 0,
      late: 1,
      onTimePct: 0,
      meanDaysLate: 3,
      pieces: 40,
      rejected: 2,
      acceptedPct: 95,
      rejectedReceipts: 1,
      rejectedWithoutNcr: 1,
      lastReceivedOn: "2026-11-23",
    },
  ],
  policy: { onTimeMin: 90, acceptedMin: null, reviewEveryMonths: 12 },
  reviews: [
    {
      supplierId: "sup_1",
      flags: ["below_on_time", "never_reviewed"],
      reviewedOn: null,
      nextReviewOn: null,
      dueSoon: false,
    },
  ],
};

function setup(quality: boolean, role: OrgInfo["role"] = "owner") {
  const posts: unknown[] = [];
  const calls: { url: string; method: string; body: unknown }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
      if (init?.method === "PUT" || url.endsWith("/performance-review")) {
        calls.push({ url, method: init?.method ?? "GET", body: JSON.parse(String(init?.body)) });
        return ok(response);
      }
      if (url.endsWith("/supplier-receipts") && init?.method === "POST") {
        posts.push(JSON.parse(String(init.body)));
        return ok({ id: "rcv_2" });
      }
      if (url.endsWith("/supplier-receipts")) return ok(response);
      return new Response("{}", { status: 404 });
    }),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ReceiptsCard
        orgId="org_1"
        info={info(quality, role)}
        suppliers={[{ id: "sup_1", name: "Acme Anodizing" }]}
        onUpgrade={() => {}}
      />
    </QueryClientProvider>,
  );
  return { posts, calls };
}

afterEach(() => vi.unstubAllGlobals());

describe("ReceiptsCard", () => {
  it("shows each supplier's figures and the deliveries against their promise", async () => {
    setup(true);
    await screen.findByTestId("supplier-performance");
    expect(screen.getByText("0 of 1")).toBeTruthy();
    expect(screen.getByText("95%")).toBeTruthy();
    expect(screen.getByText("1 with no NCR named")).toBeTruthy();
    expect(screen.getByText("3 days late")).toBeTruthy();
  });

  it("logs a delivery with numbers, and asks for the NCR only when pieces are rejected", async () => {
    const { posts } = setup(true);
    await screen.findByText("Log a delivery");
    expect(screen.queryByLabelText(/^NCR/)).toBeNull();
    fireEvent.change(screen.getByLabelText("Supplier"), { target: { value: "sup_1" } });
    fireEvent.change(screen.getByLabelText("Quantity received"), { target: { value: "12" } });
    fireEvent.change(screen.getByLabelText("Rejected at receiving"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText(/^NCR/), { target: { value: "NCR-0009" } });
    fireEvent.click(screen.getByRole("button", { name: "Log delivery" }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({
      supplierId: "sup_1",
      receivedOn: "2026-11-26",
      quantity: 12,
      rejectedQty: 1,
      ncrRef: "NCR-0009",
      dueOn: null,
    });
  });

  it("says the plan when logging is not on it, and hides the form from viewers", async () => {
    setup(false);
    await screen.findByText(/part of the Level 2 \+ Quality plan/);
    expect(
      (screen.getByRole("button", { name: "Log delivery" }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("flags a supplier below the shop's mark and never reviewed", async () => {
    setup(true);
    await screen.findByTestId("pass-marks");
    expect(screen.getByText("on time below your 90% mark")).toBeTruthy();
    expect(screen.getByText("never reviewed")).toBeTruthy();
    expect(screen.getByTestId("pass-marks").textContent).toContain("every 12 months");
    expect(screen.getByTestId("reviews-csv").getAttribute("href")).toMatch(
      /\/api\/orgs\/[^/]+\/suppliers\/performance-reviews\/export\.csv$/,
    );
  });

  it("lets an admin set the marks, blank meaning none", async () => {
    const { calls } = setup(true);
    await screen.findByTestId("pass-marks");
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    fireEvent.change(screen.getByLabelText(/On time at least/), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText(/Accepted at least/), { target: { value: "98.5" } });
    fireEvent.change(screen.getByLabelText("Review each supplier every"), {
      target: { value: "6" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save marks" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({
      method: "PUT",
      body: { onTimeMin: null, acceptedMin: 98.5, reviewEveryMonths: 6 },
    });
  });

  it("records a supplier's review with its date and decision", async () => {
    const { calls } = setup(true);
    await screen.findByTestId("supplier-performance");
    fireEvent.click(screen.getByRole("button", { name: "Record review" }));
    fireEvent.change(screen.getByLabelText("Decision"), { target: { value: "Kept approved" } });
    fireEvent.click(screen.getByRole("button", { name: "Save review" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.url).toContain("/suppliers/sup_1/performance-review");
    expect(calls[0]?.body).toEqual({ reviewedOn: "2026-11-26", note: "Kept approved" });
  });

  it("does not offer editors the marks, which are an admin setting", async () => {
    setup(true, "editor");
    await screen.findByTestId("pass-marks");
    expect(screen.queryByRole("button", { name: "Change" })).toBeNull();
    expect(screen.getByRole("button", { name: "Record review" })).toBeTruthy();
  });

  it("shows viewers the log without the form", async () => {
    setup(true, "viewer");
    await screen.findByTestId("receipts");
    expect(screen.queryByText("Log a delivery")).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Record review" })).toBeNull();
  });

  it("lists every review of a supplier, newest first", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        expect(url).toContain("/api/orgs/org_1/suppliers/sup_1/performance-reviews");
        return new Response(
          JSON.stringify({
            supplierId: "sup_1",
            supplierName: "Acme Anodizing",
            items: [
              { id: "srv_2", reviewedOn: "2026-11-01", note: "Probation: late deliveries" },
              { id: "srv_1", reviewedOn: "2025-11-01", note: "" },
            ],
          }),
          { status: 200 },
        );
      }),
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ReviewHistoryList orgId="org_1" supplierId="sup_1" />
      </QueryClientProvider>,
    );
    const list = await screen.findByRole("list", { name: "Reviews of Acme Anodizing" });
    expect(list.textContent).toContain("2026-11-01 Probation: late deliveries");
    expect(list.textContent).toContain("2025-11-01 (no decision written)");
    expect(list.textContent?.indexOf("2026-11-01")).toBeLessThan(
      list.textContent?.indexOf("2025-11-01") ?? 0,
    );
  });
});
