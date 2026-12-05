// @vitest-environment happy-dom
// The job-cost page's vendor boxes: the company's known subs and suppliers suggested, and a typed
// spelling of one offered the company's own spelling with one click (src/client/components/known-vendor.tsx).
import type { JobCostCommitmentDto, JobCostDto } from "@shared/api/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Commitments } from "../../src/client/pages/job-cost";

afterEach(() => vi.unstubAllGlobals());

const commitment: JobCostCommitmentDto = {
  id: "cmt_1",
  sovLineId: "sov_1",
  kind: "purchase_order",
  category: "material",
  vendor: "abc supply, inc.",
  reference: "PO-88213",
  description: null,
  committedOn: "2026-11-30",
  amountCents: 1_234_500,
  invoicedCents: 0,
  openCents: 1_234_500,
  overInvoicedCents: 0,
  afterAsOf: false,
  fromQuickBooks: false,
  createdAt: "2026-11-30T12:00:00Z",
};

const job = (knownVendors?: string[]) =>
  ({
    report: {
      lines: [{ sovLineId: "sov_1", itemNumber: "3", description: "Framing" }],
      totals: {},
    },
    commitments: [commitment],
    knownVendors,
  }) as unknown as JobCostDto;

const page = (d: JobCostDto, onSaved = async () => {}) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Commitments d={d} base="/b" canChange canDelete={false} onSaved={onSaved} />
    </QueryClientProvider>,
  );

it("suggests the company's vendors and offers its spelling of a typed name", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return Response.json({ id: "cmt_2" });
    }),
  );
  const onSaved = vi.fn(async () => {});
  const { container } = page(job(["ABC Supply", "Summit Rigging, LLC"]), onSaved);
  const box = screen.getByLabelText("Vendor or subcontractor") as HTMLInputElement;
  const list = container.querySelector(`datalist#${box.getAttribute("list")}`);
  expect([...(list?.querySelectorAll("option") ?? [])].map((o) => o.value)).toEqual([
    "ABC Supply",
    "Summit Rigging, LLC",
  ]);
  // The exact spelling and an unknown company get no hint.
  fireEvent.change(box, { target: { value: "ABC Supply" } });
  expect(screen.queryByText(/On your jobs as/)).toBeNull();
  fireEvent.change(box, { target: { value: "ABC Supply West" } });
  expect(screen.queryByText(/On your jobs as/)).toBeNull();
  fireEvent.change(box, { target: { value: "A.B.C. Supply Co" } });
  expect(screen.getByText(/On your jobs as ABC Supply\./)).toBeTruthy();
  fireEvent.click(screen.getAllByRole("button", { name: "Use ABC Supply" })[0] as HTMLElement);
  expect(box.value).toBe("ABC Supply");
  // A typed name is never rewritten without the click.
  fireEvent.change(box, { target: { value: "summit rigging" } });
  fireEvent.change(screen.getByPlaceholderText("18,500.00"), { target: { value: "500" } });
  fireEvent.click(screen.getByRole("button", { name: "Add" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  const post = calls.find((x) => x.init?.method === "POST");
  expect(JSON.parse(String(post?.init?.body)).vendor).toBe("summit rigging");
});

it("offers the company's spelling when editing a saved PO's vendor", async () => {
  page(job(["ABC Supply"]));
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  const box = screen.getByLabelText("Vendor for PO PO-88213 abc supply, inc.") as HTMLInputElement;
  fireEvent.click(screen.getByRole("button", { name: "Use ABC Supply" }));
  expect(box.value).toBe("ABC Supply");
});

it("renders without the list on an older response or a company with no vendors yet", () => {
  const { container } = page(job(undefined));
  expect(container.querySelector("datalist")).toBeNull();
  expect(screen.getByLabelText("Vendor or subcontractor").getAttribute("list")).toBeNull();
});
