// @vitest-environment happy-dom
// The rate sheet panel on the T&M tickets page (src/client/pages/tm-rate-sheet.tsx): an editor
// starts a sheet from the rates on the job's tickets and saves it with one PUT; a saved sheet is
// listed with its markups; a viewer sees it without the edit buttons.
import type { TmOtherRateSheetDto, TmRateSheetDto } from "@shared/api/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { RateSheetPanel } from "../../src/client/pages/tm-rate-sheet";

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

const base = "/api/orgs/o/projects/p/tm-tickets";
const saved: TmRateSheetDto = {
  labor: [{ name: "Journeyman electrician", rateCents: 9500, unit: null }],
  material: [{ name: "3/4 in EMT", rateCents: 87, unit: "ft" }],
  equipment: [],
  laborMarkupBps: 1500,
  materialMarkupBps: null,
  equipmentMarkupBps: null,
  source: "Subcontract Exhibit D",
  updatedByName: "Sam Lee",
  updatedAt: "2026-11-26T15:00:00.000Z",
};

function mount(props: Partial<Parameters<typeof RateSheetPanel>[0]>) {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => Response.json(saved));
  vi.stubGlobal("fetch", fetchMock);
  const onSaved = vi.fn(async () => undefined);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RateSheetPanel base={base} sheet={null} draft={null} canEdit onSaved={onSaved} {...props} />
    </QueryClientProvider>,
  );
  return { fetchMock, onSaved };
}

it("starts from the tickets' rates and saves the sheet with one PUT", async () => {
  const { fetchMock, onSaved } = mount({
    draft: { ...saved, labor: [{ name: "Foreman", rateCents: 11_000, unit: null }], source: null },
  });
  fireEvent.click(screen.getByText("Start from the rates on this job's tickets"));
  expect((screen.getAllByLabelText("Trade")[0] as HTMLInputElement).value).toBe("Foreman");
  fireEvent.click(screen.getByText("Save rate sheet"));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  const [url, init] = fetchMock.mock.calls[0] ?? [];
  expect(url).toBe(`${base}/rate-sheet`);
  expect(init?.method).toBe("PUT");
  expect(JSON.parse(String(init?.body))).toMatchObject({
    labor: [{ name: "Foreman", rateCents: 11_000, unit: null }],
    material: [{ name: "3/4 in EMT", rateCents: 87, unit: "ft" }],
    laborMarkupBps: 1500,
  });
});

it("lists a saved sheet, and a viewer gets no edit buttons", () => {
  mount({ sheet: saved, canEdit: false });
  expect(screen.getByText("From: Subcontract Exhibit D")).toBeTruthy();
  expect(screen.getByText("$95.00")).toBeTruthy();
  expect(screen.getByText("$0.87 / ft")).toBeTruthy();
  expect(screen.queryByText("Edit the rate sheet")).toBeNull();
});

it("copies another job's sheet into the form, saying where it came from, and saves only on Save", async () => {
  const other: TmOtherRateSheetDto = {
    projectId: "p2",
    projectName: "Gilbert Library",
    gcName: "Copper State Builders",
    closed: true,
    sheet: { ...saved, labor: [{ name: "Foreman", rateCents: 11_000, unit: null }] },
    updatedAt: "2026-10-02T15:00:00.000Z",
  };
  const fetchMock = vi.fn(async (url: string, _init?: RequestInit) =>
    Response.json(url.endsWith("/others") ? [other] : saved),
  );
  vi.stubGlobal("fetch", fetchMock);
  const onSaved = vi.fn(async () => undefined);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RateSheetPanel base={base} sheet={null} draft={null} canEdit onSaved={onSaved} />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByText("Copy from another job"));
  const pick = await screen.findByText(
    "Gilbert Library (Copper State Builders, closed): 2 rates, changed 2026-10-02",
  );
  expect(fetchMock.mock.calls[0]?.[0]).toBe(`${base}/rate-sheet/others`);
  fireEvent.click(pick);
  expect((screen.getAllByLabelText("Trade")[0] as HTMLInputElement).value).toBe("Foreman");
  expect(
    (screen.getByLabelText("Where the rates come from (optional)") as HTMLInputElement).value,
  ).toBe("Copied from Gilbert Library (Subcontract Exhibit D)");
  // Nothing saved until Save.
  expect(fetchMock).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText("Save rate sheet"));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  const [url, init] = fetchMock.mock.calls[1] ?? [];
  expect(url).toBe(`${base}/rate-sheet`);
  expect(init?.method).toBe("PUT");
  expect(JSON.parse(String(init?.body))).toMatchObject({
    labor: [{ name: "Foreman", rateCents: 11_000, unit: null }],
    laborMarkupBps: 1500,
    source: "Copied from Gilbert Library (Subcontract Exhibit D)",
  });
});

it("says so when no other job has a sheet", async () => {
  const fetchMock = vi.fn(async () => Response.json([]));
  vi.stubGlobal("fetch", fetchMock);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RateSheetPanel
        base={base}
        sheet={saved}
        draft={null}
        canEdit
        onSaved={async () => undefined}
      />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByText("Copy from another job"));
  expect(await screen.findByText(/None of your other jobs has a rate sheet yet/)).toBeTruthy();
});

it("shows the company default on a job with no sheet, and an editor gives the job its own from it", async () => {
  const company: TmRateSheetDto = { ...saved, source: "2027 standard rates" };
  const { fetchMock, onSaved } = mount({ company });
  expect(screen.getByText(/uses the company default below/)).toBeTruthy();
  expect(screen.getByText("From: 2027 standard rates")).toBeTruthy();
  // An editor (not an admin) gets no company controls.
  expect(screen.queryByText("Edit the company default")).toBeNull();
  fireEvent.click(screen.getByText("Give this job its own sheet"));
  expect(
    (screen.getByLabelText("Where the rates come from (optional)") as HTMLInputElement).value,
  ).toBe("Company default (2027 standard rates)");
  fireEvent.click(screen.getByText("Save rate sheet"));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(fetchMock.mock.calls[0]?.[0]).toBe(`${base}/rate-sheet`);
});

it("lets an admin make the job's sheet the company default, saved to the company route", async () => {
  const { fetchMock, onSaved } = mount({ sheet: saved, canSetCompany: true });
  expect(screen.getByText(/No company default yet/)).toBeTruthy();
  fireEvent.click(screen.getByText("Make this job's sheet the company default"));
  expect(screen.getByText(/Editing the company default/)).toBeTruthy();
  fireEvent.click(screen.getByText("Save company default"));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  const [url, init] = fetchMock.mock.calls[0] ?? [];
  expect(url).toBe(`${base}/rate-sheet/company`);
  expect(init?.method).toBe("PUT");
  expect(JSON.parse(String(init?.body))).toMatchObject({
    labor: [{ name: "Journeyman electrician", rateCents: 9500, unit: null }],
    source: "Subcontract Exhibit D",
  });
});
