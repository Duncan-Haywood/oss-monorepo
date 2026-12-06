// @vitest-environment happy-dom
// The Florida claim of lien draft (src/client/components/fl-claim-of-lien.tsx): it shows the prefill
// and the record-by day, prints exactly what the form shows when Print is pressed (a typed legal
// description included, blank fields left out), and says so when no Notice to Owner is recorded or
// the last day furnished is not saved. Off the Crew plan it offers the upgrade instead. The claim as
// recorded is saved with its book and page and the day served, and shows the 15-day serve-by day.
import type { FlClaimOfLienDto } from "@shared/api/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { FlClaimOfLienDraft } from "../../src/client/components/fl-claim-of-lien";

const field = (key: string, required = true, type = "text") => ({
  key,
  label: key,
  type,
  required,
  help: `help for ${key}`,
});
const draft: FlClaimOfLienDto = {
  enabled: true,
  notice: {
    id: "FL/claim-of-lien/statutory",
    title: "Claim of Lien",
    citation: "Fla. Stat. § 713.08",
    officialUrl: null,
    sendTo: "the clerk's office",
    fields: [
      field("notaryCounty", false),
      field("propertyDescription", true, "multiline"),
      field("amountUnpaid"),
      field("lastFurnishedOn", true, "date"),
      field("ntoServedBy", false),
    ] as FlClaimOfLienDto["notice"]["fields"],
    notes: ["A note."],
  },
  prefill: {
    amountUnpaid: "$5,000.00",
    lastFurnishedOn: "2026-09-18",
    ntoServedBy: "Certified mail 9589",
  },
  location: "4100 W Kennedy Blvd, Tampa FL 33609",
  outstandingCents: 450_000,
  retainageHeldCents: 50_000,
  contractSumToDateCents: 1_000_000,
  lastFurnishedOn: "2026-09-18",
  recordBy: "2026-12-17",
  ownerNoticeServed: true,
  recorded: null,
};

// Unit test files share a worker and its window (isolate: false), so the download's anchor click is
// stubbed and the URL statics spied and restored, as tx-lien-affidavit.test.tsx explains.
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function setup(dto: FlClaimOfLienDto = draft) {
  const fetchMock = vi.fn(async (url: string) =>
    url.endsWith(".pdf")
      ? new Response(new Blob(["%PDF-1.4"]), {
          status: 200,
          headers: { "Content-Disposition": 'attachment; filename="florida-claim-of-lien.pdf"' },
        })
      : new Response(JSON.stringify(dto), { status: 200 }),
  );
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(URL, "createObjectURL").mockImplementation(() => "blob:x");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  render(
    <QueryClientProvider client={new QueryClient()}>
      <FlClaimOfLienDraft base="/api/orgs/o/projects/p" savedKey="0" />
    </QueryClientProvider>,
  );
  return fetchMock;
}

it("prints what the form shows, the typed legal description included and blanks left out", async () => {
  const fetchMock = setup();
  expect(await screen.findByText(/record by 2026-12-17/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /draft the claim of lien/i }));
  expect(screen.getByText(/the job's address on file is 4100 W Kennedy Blvd/)).toBeInTheDocument();
  expect(screen.getByText(/recorded by 2026-12-17 \(90 calendar days/)).toBeInTheDocument();
  expect(screen.getByLabelText(/^amountUnpaid/)).toHaveValue("$5,000.00");
  expect(screen.getByLabelText(/^lastFurnishedOn/)).toHaveAttribute("type", "date");
  fireEvent.change(screen.getByLabelText(/^propertyDescription/), {
    target: { value: "Lot 4, Block 2, Bayshore Commons" },
  });
  fireEvent.click(screen.getByRole("button", { name: /print the claim of lien/i }));
  await waitFor(() =>
    expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith(".pdf"))).toBe(true),
  );
  const call = fetchMock.mock.calls.find(([u]) => String(u).endsWith(".pdf")) as unknown as [
    string,
    RequestInit,
  ];
  expect(call[0]).toBe("/api/orgs/o/projects/p/notices/fl/claim-of-lien.pdf");
  expect(JSON.parse(String(call[1].body))).toEqual({
    fields: {
      propertyDescription: "Lot 4, Block 2, Bayshore Commons",
      amountUnpaid: "$5,000.00",
      lastFurnishedOn: "2026-09-18",
      ntoServedBy: "Certified mail 9589",
    },
  });
});

it("says when no Notice to Owner is recorded and the last day furnished is not saved", async () => {
  setup({ ...draft, ownerNoticeServed: false, recordBy: null, lastFurnishedOn: null });
  fireEvent.click(await screen.findByRole("button", { name: /draft the claim of lien/i }));
  expect(screen.getByText(/no Notice to Owner is recorded above/)).toBeInTheDocument();
  expect(
    screen.getByText(/Save the last day furnished on the lien deadline panel/),
  ).toBeInTheDocument();
  expect(screen.queryByText(/record by/)).toBeNull();
});

it("off the Crew plan, offers the plan instead of the form", async () => {
  setup({ ...draft, enabled: false });
  expect(
    await screen.findByText(/comes with lien waivers and notices in the Crew plan/),
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /draft the claim of lien/i })).toBeNull();
});

it("saves the claim as recorded and shows the 15-day serve-by day until it is served", async () => {
  const fetchMock = setup({
    ...draft,
    recorded: {
      recordedOn: "2026-12-10",
      recording: "OR Book 1234, Page 567",
      servedOn: null,
      serveBy: "2026-12-25",
      enforceBy: "2027-12-10",
      contestServedOn: null,
      contestSuitBy: null,
    },
  });
  expect(await screen.findByTestId("fl-lien-recorded-status")).toHaveTextContent(
    /Recorded 2026-12-10 \(OR Book 1234, Page 567\)\. Serve it on the owner by 2026-12-25/,
  );
  expect(screen.getByLabelText(/Day recorded by the clerk/)).toHaveValue("2026-12-10");
  fireEvent.change(screen.getByLabelText(/Day served on the owner/), {
    target: { value: "2026-12-12" },
  });
  fireEvent.click(screen.getByRole("button", { name: /save the recording/i }));
  await waitFor(() =>
    expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith("/recorded"))).toBe(true),
  );
  const call = fetchMock.mock.calls.find(([u]) => String(u).endsWith("/recorded")) as unknown as [
    string,
    RequestInit,
  ];
  expect(call[1].method).toBe("PUT");
  expect(JSON.parse(String(call[1].body))).toEqual({
    recordedOn: "2026-12-10",
    recording: "OR Book 1234, Page 567",
    servedOn: "2026-12-12",
    contestServedOn: null,
  });
  expect(screen.getByTestId("fl-lien-life")).toHaveTextContent(
    /the lien ends 2027-12-10 \(1 year after recording, § 713\.22\(1\)\)/,
  );
});

it("saves the owner's notice of contest and shows the 60-day suit-by day (§ 713.22(2))", async () => {
  const fetchMock = setup({
    ...draft,
    recorded: {
      recordedOn: "2026-12-10",
      recording: null,
      servedOn: "2026-12-12",
      serveBy: "2026-12-25",
      enforceBy: "2027-12-10",
      contestServedOn: "2027-01-04",
      contestSuitBy: "2027-03-05",
    },
  });
  expect(await screen.findByTestId("fl-lien-life")).toHaveTextContent(
    /notice of contest was served on you 2027-01-04: a suit to enforce the lien must be brought by 2027-03-05 \(60 days after service, § 713\.22\(2\)\)/,
  );
  expect(screen.getByLabelText(/notice of contest served on you/)).toHaveValue("2027-01-04");
  fireEvent.change(screen.getByLabelText(/notice of contest served on you/), {
    target: { value: "" },
  });
  fireEvent.click(screen.getByRole("button", { name: /save the recording/i }));
  await waitFor(() =>
    expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith("/recorded"))).toBe(true),
  );
  const call = fetchMock.mock.calls.find(([u]) => String(u).endsWith("/recorded")) as unknown as [
    string,
    RequestInit,
  ];
  expect(JSON.parse(String(call[1].body))).toMatchObject({ contestServedOn: null });
});

it("before recording, says so and keeps Save off until a day is entered", async () => {
  setup();
  expect(await screen.findByTestId("fl-lien-recorded-status")).toHaveTextContent(
    /Not recorded yet/,
  );
  expect(screen.getByRole("button", { name: /save the recording/i })).toBeDisabled();
  expect(screen.queryByRole("button", { name: /^clear$/i })).toBeNull();
});
