// @vitest-environment happy-dom
// The Texas lien affidavit draft (src/client/components/tx-lien-affidavit.tsx): it shows the prefill,
// prints exactly what the form shows when Print is pressed (a typed legal description included), and
// an original contractor's or homestead choice changes what is sent. The retainage version asks for
// its own draft, has no original-contractor choice and sends `retainage: true`.
import type { TxLienAffidavitDto } from "@shared/api/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { TxLienAffidavitDraft } from "../../src/client/components/tx-lien-affidavit";

const field = (key: string, required = true, type = "multiline") => ({
  key,
  label: key,
  type,
  required,
  help: `help for ${key}`,
});
const draft: TxLienAffidavitDto = {
  enabled: true,
  kind: "work",
  retainageHeldCents: 50_000,
  originalEndedOn: null,
  notice: {
    id: "TX/lien-affidavit/53.054",
    title: "Texas lien affidavit, § 53.054",
    citation: "Tex. Prop. Code § 53.054",
    officialUrl: null,
    sendTo: "the county clerk",
    fields: [
      field("county", true, "text"),
      field("amountClaimed", true, "text"),
      field("workMonths", false),
      field("propertyDescription"),
      field("noticesSent", false),
    ] as TxLienAffidavitDto["notice"]["fields"],
    notes: ["A note."],
  },
  prefill: {
    amountClaimed: "$4,500.00",
    workMonths: "October 2026",
    noticesSent:
      "2026-11-29: notice of claim for unpaid labor or materials, sent by certified mail",
  },
  location: "1900 Aldrich St, Austin TX 78723",
  outstandingCents: 450_000,
  unpaidMonthCount: 1,
  ownerNoticeCount: 1,
};

// Unit test files share a worker and its window (isolate: false). The download's real anchor
// click navigated that window to "blob:x", and every later file that reads window.location
// (the unsubscribe page) failed: the 2026-11-30 deploy went red. So the click is stubbed, as the
// other download tests do, and the URL statics are spied and restored, never assigned.
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function setup(retainage = false, dto: TxLienAffidavitDto = draft) {
  const fetchMock = vi.fn(async (url: string) =>
    url.endsWith(".pdf")
      ? new Response(new Blob(["%PDF-1.4"]), {
          status: 200,
          headers: { "Content-Disposition": 'attachment; filename="texas-lien-affidavit.pdf"' },
        })
      : new Response(JSON.stringify(dto), { status: 200 }),
  );
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(URL, "createObjectURL").mockImplementation(() => "blob:x");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TxLienAffidavitDraft base="/api/orgs/o/projects/p" savedKey="0" retainage={retainage} />
    </QueryClientProvider>,
  );
  return fetchMock;
}

const sentBody = (fetchMock: ReturnType<typeof setup>) => {
  const call = fetchMock.mock.calls.find(([u]) => String(u).endsWith(".pdf")) as unknown as [
    string,
    RequestInit,
  ];
  return JSON.parse(String(call[1].body));
};

it("prints what the form shows, typed legal description and the log's notices included", async () => {
  const fetchMock = setup();
  fireEvent.click(await screen.findByRole("button", { name: /draft the affidavit/i }));
  expect(screen.getByText(/the job's address on file is 1900 Aldrich St/)).toBeInTheDocument();
  expect(screen.getByLabelText(/^amountClaimed/)).toHaveValue("$4,500.00");
  fireEvent.change(screen.getByLabelText(/^county/), { target: { value: "Travis" } });
  fireEvent.change(screen.getByLabelText(/^propertyDescription/), {
    target: { value: "Lot 4, Block B, Mueller Section 12" },
  });
  fireEvent.click(screen.getByRole("button", { name: /print the affidavit/i }));
  await waitFor(() =>
    expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith(".pdf"))).toBe(true),
  );
  expect(sentBody(fetchMock)).toEqual({
    homestead: false,
    fields: {
      county: "Travis",
      amountClaimed: "$4,500.00",
      workMonths: "October 2026",
      propertyDescription: "Lot 4, Block B, Mueller Section 12",
      noticesSent: draft.prefill.noticesSent,
    },
  });
});

it("an original contractor's leaves off the months and notices; a homestead says so", async () => {
  const fetchMock = setup();
  fireEvent.click(await screen.findByRole("button", { name: /draft the affidavit/i }));
  fireEvent.click(screen.getByLabelText(/we are the original contractor/i));
  fireEvent.click(screen.getByLabelText(/owner's homestead/i));
  expect(screen.queryByLabelText(/^workMonths/)).toBeNull();
  expect(screen.queryByLabelText(/^noticesSent/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /print the affidavit/i }));
  await waitFor(() =>
    expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith(".pdf"))).toBe(true),
  );
  expect(sentBody(fetchMock)).toEqual({ homestead: true, fields: { amountClaimed: "$4,500.00" } });
});

it("the retainage version asks for its own draft and sends retainage: true", async () => {
  const retainageDraft: TxLienAffidavitDto = {
    ...draft,
    kind: "retainage",
    originalEndedOn: "2026-10-14",
    notice: {
      ...draft.notice,
      id: "TX/lien-affidavit/53.054/retainage",
      fields: [
        ...draft.notice.fields,
        field("originalContractEnded", true, "text"),
      ] as TxLienAffidavitDto["notice"]["fields"],
    },
    prefill: {
      ...draft.prefill,
      amountClaimed: "$500.00",
      originalContractEnded: "completed on 2026-10-14",
    },
  };
  const fetchMock = setup(true, retainageDraft);
  fireEvent.click(await screen.findByRole("button", { name: /draft the retainage affidavit/i }));
  expect(String(fetchMock.mock.calls[0]?.[0])).toContain("lien-affidavit?kind=retainage");
  expect(
    screen.getByText(/\$500\.00 retainage held on its latest sent pay app/),
  ).toBeInTheDocument();
  expect(screen.queryByLabelText(/we are the original contractor/i)).toBeNull();
  expect(screen.getByLabelText(/^originalContractEnded/)).toHaveValue("completed on 2026-10-14");
  fireEvent.click(screen.getByRole("button", { name: /print the affidavit/i }));
  await waitFor(() =>
    expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith(".pdf"))).toBe(true),
  );
  expect(sentBody(fetchMock)).toEqual({
    homestead: false,
    retainage: true,
    fields: {
      amountClaimed: "$500.00",
      workMonths: "October 2026",
      noticesSent: draft.prefill.noticesSent,
      originalContractEnded: "completed on 2026-10-14",
    },
  });
});
