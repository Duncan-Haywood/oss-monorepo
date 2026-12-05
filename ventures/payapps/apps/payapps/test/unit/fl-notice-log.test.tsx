// @vitest-environment happy-dom

// The Florida notices log: a mailed notice past the 40 days asks for a delivery date or how it came
// back (§ 713.18(3)); marking it returned sends only `returnedAs`; a returned one stops asking for a
// delivery date; a hand delivery never offers the return.
import type { FlNoticeLogDto, FlNoticeSendDto } from "@shared/api/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { FlNoticeLog } from "../../src/client/components/fl-notice-log";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const send = (fields: Partial<FlNoticeSendDto>): FlNoticeSendDto => ({
  id: "s1",
  recipient: "owner",
  recipientNameAddress: "Seagrape Holdings LLC",
  method: "certified-mail",
  sentOn: "2026-04-12",
  deliveredOn: null,
  returnedAs: null,
  tracking: null,
  servedOn: null,
  basis: "delivery",
  onTime: null,
  timing: null,
  fileCount: 0,
  ...fields,
});

const log = (sends: FlNoticeSendDto[]): FlNoticeLogDto => ({
  firstFurnishedOn: "2026-03-01",
  serveBy: "2026-04-15",
  mailBy: "2026-04-10",
  sends,
  missing: [],
  methods: [
    { id: "certified-mail", label: "Certified mail" },
    { id: "hand-delivery", label: "Hand delivery" },
  ],
  returnReasons: [
    { id: "refused", label: "Refused" },
    { id: "unclaimed", label: "Unclaimed" },
  ],
  recipients: [{ id: "owner", label: "Owner" }],
  recipientPrefill: {},
  tier: null,
  tiers: [{ id: "subcontractor", label: "A subcontractor" }],
});

const show = (l: FlNoticeLogDto) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <FlNoticeLog base="/api/orgs/o/projects/p" log={l} />
    </QueryClientProvider>,
  );

it("past the 40 days: asks for the delivery date or the way back, and PATCHes only returnedAs", async () => {
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response("{}", { headers: { "content-type": "application/json" } }));
  show(log([send({})]));
  expect(screen.getByText("Delivered on")).toBeTruthy();
  const select = screen.getByLabelText(/Came back undelivered/) as unknown as HTMLSelectElement;
  fireEvent.change(select, { target: { value: "unclaimed" } });
  // The claim of lien draft under the log loads its own GET; the record's PATCH is the one here.
  const isPatch = ([u]: unknown[]) => String(u) === "/api/orgs/o/projects/p/notices/fl/sends/s1";
  await waitFor(() => expect(fetchMock.mock.calls.some(isPatch)).toBe(true));
  const [url, init] = fetchMock.mock.calls.find(isPatch) as [string, RequestInit];
  expect(url).toBe("/api/orgs/o/projects/p/notices/fl/sends/s1");
  expect(init.method).toBe("PATCH");
  expect(JSON.parse(String(init.body))).toEqual({ returnedAs: "unclaimed" });
});

it("a returned notice reads as returned and stops asking for a delivery date", () => {
  show(log([send({ returnedAs: "refused", basis: "returned", servedOn: "2026-04-12" })]));
  expect(screen.queryByText("Delivered on")).toBeNull();
  expect(screen.getByText(/returned: refused/)).toBeTruthy();
  expect(
    (screen.getByLabelText(/Came back undelivered/) as unknown as HTMLSelectElement).value,
  ).toBe("refused");
});

it("a hand delivery or a delivered notice offers no return", () => {
  show(
    log([
      send({ id: "h", method: "hand-delivery", basis: "delivery", servedOn: "2026-04-12" }),
      send({ id: "d", deliveredOn: "2026-04-14", servedOn: "2026-04-14" }),
    ]),
  );
  expect(screen.queryByLabelText(/Came back undelivered/)).toBeNull();
});
