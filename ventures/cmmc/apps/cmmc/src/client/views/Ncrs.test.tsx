// @vitest-environment happy-dom

import type { NcrCostSummary } from "@shared/nonconforming";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { OrgInfo } from "../lib/types";
import { costFromInput, type NcrItem, NcrsView, partLine } from "./Ncrs";

const info = (quality: boolean, role: OrgInfo["role"] = "owner"): OrgInfo =>
  ({
    org: { id: "org_1", name: "Acme" },
    role,
    profile: { targetLevel: 2 },
    plan: { key: quality ? "quality" : "level2", name: "Plan", level2: true, quality },
  }) as unknown as OrgInfo;

const ncr: NcrItem = {
  id: "ncr_1",
  ref: "NCR-0001",
  foundOn: "2026-11-20",
  source: "in_process",
  partNumber: "BRKT-114",
  partRev: "C",
  jobRef: "J5512",
  customer: "",
  supplier: "",
  quantity: 6,
  description: "Bore measured 11.97",
  containment: "Tagged red",
  disposition: null,
  dispositionBy: "",
  dispositionOn: null,
  customerApproval: "",
  dispositionNotes: "",
  reinspectedOn: null,
  reinspectedBy: "",
  closedOn: null,
  correctiveActionRef: "",
  costCents: null,
  status: "awaiting_disposition",
  reminders: [],
};

const noCost: NcrCostSummary = {
  from: "2025-11-01",
  to: "2026-11-29",
  ncrs: 0,
  costed: 0,
  totalCents: 0,
  byDisposition: [],
  costliestParts: [],
  byMonth: [],
};

function setup(
  quality: boolean,
  items: NcrItem[] = [ncr],
  role: OrgInfo["role"] = "owner",
  cost: NcrCostSummary = noCost,
) {
  const calls: { url: string; method: string; body: unknown }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const ok = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
      if (init?.method && init.method !== "GET") {
        calls.push({
          url,
          method: init.method,
          body: init.body ? JSON.parse(String(init.body)) : null,
        });
        return ok(ncr);
      }
      if (url.endsWith("/ncrs")) return ok({ today: "2026-11-29", items, repeats: [], cost });
      return new Response("{}", { status: 404 });
    }),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NcrsView orgId="org_1" info={info(quality, role)} onUpgrade={() => {}} />
    </QueryClientProvider>,
  );
  return { calls };
}

afterEach(() => vi.unstubAllGlobals());

describe("NcrsView", () => {
  it("writes the part line", () => {
    expect(partLine(ncr)).toBe("BRKT-114 rev C · job J5512");
    expect(partLine({ partNumber: "", partRev: "", jobRef: "77" })).toBe("job 77");
  });

  it("logs an NCR", async () => {
    const { calls } = setup(true, []);
    expect(await screen.findByText("No NCRs logged yet.")).toBeTruthy();
    fireEvent.click(screen.getByText("Log nonconforming parts"));
    fireEvent.change(screen.getByLabelText("Part number"), { target: { value: "SHAFT-9" } });
    fireEvent.change(screen.getByLabelText("Pieces affected"), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText(/^What is wrong/), {
      target: { value: "Thread 1/2-13 no-go gauge enters" },
    });
    fireEvent.click(screen.getByText("Log NCR"));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({
      url: "/api/orgs/org_1/ncrs",
      method: "POST",
      body: { partNumber: "SHAFT-9", quantity: 3, foundOn: "2026-11-29", source: "in_process" },
    });
  });

  it("records a disposition and raises a corrective action", async () => {
    const { calls } = setup(true);
    fireEvent.click(await screen.findByText("Update"));
    fireEvent.change(screen.getByLabelText("Disposition"), { target: { value: "scrap" } });
    fireEvent.change(screen.getByLabelText("Decided by"), { target: { value: "QA" } });
    fireEvent.click(screen.getByText("Save"));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({
      url: "/api/orgs/org_1/ncrs/ncr_1",
      method: "PATCH",
      body: { disposition: "scrap", dispositionBy: "QA", dispositionOn: "2026-11-29" },
    });
    fireEvent.click(screen.getByText("Raise a corrective action"));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]).toMatchObject({
      url: "/api/orgs/org_1/ncrs/ncr_1/corrective-action",
      method: "POST",
    });
  });

  it("sends the cost typed on a new NCR in cents, and refuses one that is not an amount", async () => {
    const { calls } = setup(true, []);
    fireEvent.click(await screen.findByText("Log nonconforming parts"));
    fireEvent.change(screen.getByLabelText("Part number"), { target: { value: "SHAFT-9" } });
    fireEvent.change(screen.getByLabelText(/^What is wrong/), { target: { value: "Bad thread" } });
    fireEvent.change(screen.getByLabelText(/^Cost/), { target: { value: "about 300" } });
    fireEvent.click(screen.getByText("Log NCR"));
    expect(await screen.findByText(/Give the cost as an amount/)).toBeTruthy();
    expect(calls).toHaveLength(0);
    fireEvent.change(screen.getByLabelText(/^Cost/), { target: { value: "$1,250.50" } });
    fireEvent.click(screen.getByText("Log NCR"));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.body).toMatchObject({ partNumber: "SHAFT-9", costCents: 125050 });
    expect(calls[0]?.body).not.toHaveProperty("cost");
  });

  it("edits and clears the cost with the disposition", async () => {
    const { calls } = setup(true, [{ ...ncr, costCents: 48000 }]);
    expect(await screen.findByText(/cost 480\.00/)).toBeTruthy();
    fireEvent.click(screen.getByText("Update"));
    const box = screen.getByLabelText(/^Cost of this NCR/) as HTMLInputElement;
    expect(box.value).toBe("480.00");
    fireEvent.change(box, { target: { value: "" } });
    fireEvent.click(screen.getByText("Save"));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.body).toMatchObject({ costCents: null });
  });

  it("shows the cost of the last twelve months when NCRs carry one", async () => {
    setup(true, [{ ...ncr, costCents: 48000 }], "owner", {
      ...noCost,
      ncrs: 3,
      costed: 2,
      totalCents: 123400,
      byDisposition: [
        { label: "Scrap", cents: 75400, ncrs: 1 },
        { label: "Rework", cents: 48000, ncrs: 1 },
      ],
      costliestParts: [{ label: "BRKT-114", cents: 123400, ncrs: 2 }],
      byMonth: [{ label: "2026-11", cents: 123400, ncrs: 2 }],
    });
    expect(await screen.findByText("Cost of nonconforming parts, last twelve months")).toBeTruthy();
    expect(screen.getAllByText("1,234.00").length).toBeGreaterThan(0);
    expect(screen.getByText(/1 carry no cost/)).toBeTruthy();
    expect(screen.getByText("Scrap: 754.00 (1)")).toBeTruthy();
    expect(screen.getByText("BRKT-114: 1,234.00 (2 NCRs)")).toBeTruthy();
  });

  it("reads the cost box", () => {
    expect(costFromInput("")).toEqual({ cents: null });
    expect(costFromInput(" 80 ")).toEqual({ cents: 8000 });
    expect(costFromInput("80,50")).toHaveProperty("error");
  });

  it("is read only without the Quality plan", async () => {
    setup(false);
    expect(await screen.findByText("Read only on this plan")).toBeTruthy();
    fireEvent.click(await screen.findByText("Details"));
    expect(screen.queryByText("Save")).toBeNull();
    expect(screen.queryByText("Log nonconforming parts")).toBeNull();
  });
});
