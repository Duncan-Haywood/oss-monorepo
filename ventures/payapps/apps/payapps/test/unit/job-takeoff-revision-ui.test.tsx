// @vitest-environment happy-dom
// The job page's "Compare a revised takeoff": a job won from an estimate links back to it, re-runs
// that estimate's takeoff (here, pasted revised rows) and posts the priced difference as a pending
// change order on this job. A job with no won estimate, or a member the estimates list is refused
// to, sees nothing.
import type { EstimateDetailDto, ProjectDetailDto } from "@shared/api/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import {
  JobTakeoffRevision,
  wonEstimateFor,
} from "../../src/client/components/job-takeoff-revision";

vi.setConfig({ testTimeout: 15_000 });
afterEach(() => vi.unstubAllGlobals());

const job = {
  id: "prj_1",
  sovLines: [{ id: "sov_1", itemNumber: "1", description: "Framing" }],
  changeOrders: [{ number: "CO-1" }],
} as unknown as ProjectDetailDto;

const estimate = {
  id: "est_7",
  label: "EST-0007",
  status: "won",
  projectId: "prj_1",
  markupBps: { labor: 0, material: 1000, equipment: 0, subcontract: 0, other: 0 },
  materialTaxBps: 500,
  alternates: {},
  acceptedAlternates: [],
  lines: [
    {
      bidItem: "Framing",
      category: "material",
      description: "Stud 2x4 8 ft",
      quantityMilli: 100_000,
      unit: "pcs",
      unitCostMicros: 4_000_000,
    },
  ],
} as unknown as EstimateDetailDto;

const PASTE = "section,item,size,length,qty,unit,note,cost\nFraming,Stud,2x4,8 ft,120,pcs,,";

function server(listStatus = 200, items: unknown[] = [estimate]) {
  const calls: { url: string; method: string; body?: unknown }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ url, method, body });
      const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });
      if (url === "/api/orgs/o/estimates")
        return listStatus === 200
          ? json({ items, pipeline: {}, nextNumber: 8 })
          : json({ error: "Forbidden" }, listStatus);
      if (url === "/api/orgs/o/estimates/est_7") return json(estimate);
      if (url === "/api/orgs/o/estimates/est_7/takeoff-plan") return json(null);
      if (url === "/api/orgs/o/projects/prj_1/change-orders") return json(job);
      return json({ error: `unexpected ${url}` }, 404);
    }),
  );
  return calls;
}

function mount(onSaved = vi.fn()) {
  const root = createRootRoute({
    component: () => <JobTakeoffRevision orgId="o" job={job} onSaved={onSaved} />,
  });
  const router = createRouter({
    routeTree: root,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  );
  return onSaved;
}

it("finds only the won estimate for this job", () => {
  const list = (items: unknown[]) => ({ items }) as never;
  expect(wonEstimateFor(list([estimate]), "prj_1")?.id).toBe("est_7");
  expect(wonEstimateFor(list([estimate]), "prj_2")).toBeNull();
  expect(wonEstimateFor(list([{ ...estimate, status: "lost" }]), "prj_1")).toBeNull();
  expect(wonEstimateFor(undefined, "prj_1")).toBeNull();
});

it("links the bid and posts the revised takeoff as a pending change order on the job", async () => {
  const calls = server();
  const onSaved = mount();
  const link = await screen.findByRole("link", { name: "EST-0007" });
  expect(link.getAttribute("href")).toBe("/orgs/o/estimates/est_7");
  fireEvent.click(await screen.findByText("Compare a revised takeoff"));
  fireEvent.change(screen.getByLabelText("Revised takeoff rows"), { target: { value: PASTE } });
  fireEvent.click(screen.getByText("Compare pasted rows"));
  // 20 more studs at $4.00: $80 cost, $4 tax, $8.40 markup.
  fireEvent.click(screen.getByText("Create pending change order for +$92.40"));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(calls.find((c) => c.method === "POST")).toEqual({
    url: "/api/orgs/o/projects/prj_1/change-orders",
    method: "POST",
    body: {
      number: "CO-2",
      description: "Revised takeoff against EST-0007: Framing +$92.40",
      // The bid's cost of the change ($80 + $4 tax) becomes the line's job-cost budget.
      items: [
        {
          sovLineId: "sov_1",
          amountCents: 9240,
          budgetCents: 8400,
          budgetSplit: { material: 8400 },
        },
      ],
    },
  });
});

it("shows nothing for a job with no won estimate", async () => {
  const calls = server(200, [{ ...estimate, projectId: "prj_other" }]);
  mount();
  await waitFor(() => expect(calls.length).toBe(1));
  expect(screen.queryByText("Compare a revised takeoff")).toBeNull();
  expect(screen.queryByText(/Won from/)).toBeNull();
});

it("shows nothing when the estimates list is refused", async () => {
  const calls = server(403);
  mount();
  await waitFor(() => expect(calls.length).toBe(1));
  expect(screen.queryByText(/Won from/)).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
});
