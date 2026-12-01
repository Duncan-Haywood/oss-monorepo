// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { OrgInfo } from "../lib/types";
import { ReceiptsCard, type ReceiptsResponse } from "./Receipts";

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
};

function setup(quality: boolean, role: OrgInfo["role"] = "owner") {
  const posts: unknown[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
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
  return { posts };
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

  it("shows viewers the log without the form", async () => {
    setup(true, "viewer");
    await screen.findByTestId("receipts");
    expect(screen.queryByText("Log a delivery")).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  });
});
