// @vitest-environment happy-dom
// Numbering a purchase order a won estimate made, and editing any PO or subcontract, on the
// job-cost page (src/client/components/commitment-edit.ts).
import type { JobCostCommitmentDto, JobCostDto } from "@shared/api/types";
import type { SubCertificateGap } from "@shared/sub-certificates";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import {
  awaitingPoNumber,
  commitmentDraft,
  commitmentPatch,
} from "../../src/client/components/commitment-edit";
import { Commitments, SubInsuranceWarning } from "../../src/client/pages/job-cost";

afterEach(() => vi.unstubAllGlobals());

const commitment = (over: Partial<JobCostCommitmentDto> = {}): JobCostCommitmentDto => ({
  id: "cmt_1",
  sovLineId: "sov_1",
  kind: "purchase_order",
  category: "material",
  vendor: "Valley Lumber",
  reference: "Quote on EST-0007",
  description: null,
  committedOn: "2026-11-30",
  amountCents: 1_234_500,
  invoicedCents: 0,
  openCents: 1_234_500,
  overInvoicedCents: 0,
  afterAsOf: false,
  fromQuickBooks: false,
  createdAt: "2026-11-30T12:00:00Z",
  ...over,
});

it("sends only the PO number when that is all that changed", () => {
  const c = commitment();
  expect(commitmentPatch(c, { ...commitmentDraft(c), reference: "  PO-88213 " })).toEqual({
    reference: "PO-88213",
  });
});

it("sends nothing when nothing changed, and clears a blanked number or note to null", () => {
  const c = commitment({ description: "Lumber package" });
  expect(commitmentPatch(c, commitmentDraft(c))).toEqual({});
  expect(commitmentPatch(c, { ...commitmentDraft(c), reference: " ", description: "" })).toEqual({
    reference: null,
    description: null,
  });
});

it("takes a change order's new total, a corrected vendor and a note together", () => {
  const c = commitment();
  expect(
    commitmentPatch(c, {
      ...commitmentDraft(c),
      amount: "13,000.10",
      vendor: "Valley Lumber Co.",
      description: "Delivered in two drops",
    }),
  ).toEqual({
    amountCents: 1_300_010,
    vendor: "Valley Lumber Co.",
    description: "Delivered in two drops",
  });
});

it("refuses a zero amount, a blank vendor and over-long fields with a reason", () => {
  const c = commitment();
  const d = commitmentDraft(c);
  expect(() => commitmentPatch(c, { ...d, amount: "0" })).toThrow("Enter the committed amount");
  expect(() => commitmentPatch(c, { ...d, amount: "abc" })).toThrow("Enter the committed amount");
  expect(() => commitmentPatch(c, { ...d, vendor: "  " })).toThrow("Enter the vendor");
  expect(() => commitmentPatch(c, { ...d, reference: "x".repeat(101) })).toThrow("100 characters");
  expect(() => commitmentPatch(c, { ...d, vendor: "x".repeat(201) })).toThrow("200 characters");
  expect(() => commitmentPatch(c, { ...d, description: "x".repeat(301) })).toThrow(
    "300 characters",
  );
});

it("knows an order made from the bid and not yet numbered", () => {
  expect(awaitingPoNumber(commitment())).toBe(true);
  expect(awaitingPoNumber(commitment({ reference: "PO-88213" }))).toBe(false);
  expect(awaitingPoNumber(commitment({ reference: null }))).toBe(false);
  expect(awaitingPoNumber(commitment({ kind: "subcontract" }))).toBe(false);
});

const job = (c: JobCostCommitmentDto) =>
  ({
    report: {
      lines: [{ sovLineId: "sov_1", itemNumber: "3", description: "Framing" }],
      totals: {},
    },
    commitments: [c],
  }) as unknown as JobCostDto;

it("on the page: Edit, type the PO number, Save sends one PATCH with only the number", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return Response.json({ ok: true });
    }),
  );
  const onSaved = vi.fn(async () => {});
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Commitments
        d={job(commitment())}
        base="/api/orgs/org_1/projects/prj_1/job-cost"
        canChange
        canDelete={false}
        onSaved={onSaved}
      />
    </QueryClientProvider>,
  );
  expect(screen.getByText(/once the order is placed, click Edit and type its PO/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  fireEvent.change(screen.getByLabelText("PO number for PO Quote on EST-0007 Valley Lumber"), {
    target: { value: "PO-88213" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  const patches = calls.filter((x) => x.init?.method === "PATCH");
  expect(patches).toHaveLength(1);
  expect(patches[0]?.url).toBe("/api/orgs/org_1/projects/prj_1/job-cost/commitments/cmt_1");
  expect(JSON.parse(String(patches[0]?.init?.body))).toEqual({ reference: "PO-88213" });
});

it("on the page: a viewer sees no Edit and no prompt to number the order", () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Commitments
        d={job(commitment())}
        base="/b"
        canChange={false}
        canDelete={false}
        onSaved={async () => {}}
      />
    </QueryClientProvider>,
  );
  expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  expect(screen.queryByText(/click Edit and type its PO/)).toBeNull();
});

const gap = (over: Partial<SubCertificateGap> = {}): SubCertificateGap => ({
  vendor: "Ace Drywall",
  projectId: "prj_1",
  projectName: "Main St",
  kind: "workers_comp",
  problem: "expired",
  certificateId: "sc_1",
  expiresOn: "2026-11-20",
  daysLeft: -11,
  message: "",
  ...over,
});

it("on the page: a subcontract whose sub's certificate lapsed says so, with the link", () => {
  const d = {
    ...job(commitment({ kind: "subcontract", vendor: "ACE Drywall, Inc.", reference: "SC-4" })),
    subInsuranceGaps: [gap()],
  } as JobCostDto;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Commitments
        d={d}
        base="/api/orgs/org_1/projects/prj_1/job-cost"
        canChange={false}
        canDelete={false}
        onSaved={async () => {}}
      />
    </QueryClientProvider>,
  );
  const note = screen.getByRole("note");
  expect(note.textContent).toContain(
    "Ace Drywall: workers' compensation expired 2026-11-20. Get a current certificate before paying them.",
  );
  expect(screen.getByRole("link", { name: "Subs' insurance" }).getAttribute("href")).toBe(
    "/orgs/org_1/sub-insurance",
  );
});

it("says nothing for a purchase order, another vendor or a job with no gaps", () => {
  const d = { ...job(commitment()), subInsuranceGaps: [gap()] } as JobCostDto;
  const { container } = render(
    <>
      <SubInsuranceWarning d={d} base="/api/orgs/org_1/x" vendor="Bolt Electric" />
      <SubInsuranceWarning d={d} base="/api/orgs/org_1/x" vendor="" />
      <SubInsuranceWarning
        d={{ ...d, subInsuranceGaps: [] }}
        base="/api/orgs/org_1/x"
        vendor="Ace Drywall"
      />
    </>,
  );
  expect(container.textContent).toBe("");
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Commitments d={d} base="/b" canChange={false} canDelete={false} onSaved={async () => {}} />
    </QueryClientProvider>,
  );
  expect(screen.queryByRole("note")).toBeNull();
});

it("warns before a cost is entered for the sub, by the vendor typed", () => {
  const d = {
    ...job(commitment()),
    subInsuranceGaps: [gap({ problem: "missing", expiresOn: null })],
  } as JobCostDto;
  render(<SubInsuranceWarning d={d} base="/api/orgs/org_1/x" vendor="ace drywall llc" />);
  expect(screen.getByRole("note").textContent).toContain(
    "Ace Drywall: no workers' compensation certificate on file. Get a current certificate before paying them.",
  );
});
