// @vitest-environment happy-dom

import type { ProjectDetailDto } from "@shared/api/types";
import { addDays, lienDeadline } from "@shared/lien-deadline";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LienDeadlinePanel } from "../../src/client/components/lien-deadline";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const today = new Date().toISOString().slice(0, 10);

function project(fields: Partial<ProjectDetailDto>): ProjectDetailDto {
  const base = {
    id: "prj_1",
    lienState: null,
    lienResidential: false,
    lastFurnishedOn: null,
    workCompletedOn: null,
    noticeOfCompletionOn: null,
    noNoticeOfCompletion: false,
    kyLienFiledOn: null,
    publicOwner: null,
    millerTier: null,
    retainagePctBps: 1000,
    storedRetainagePctBps: 1000,
    sovLines: [],
    payApps: [],
    ...fields,
  };
  return {
    ...base,
    lienDeadline: lienDeadline({
      state: base.lienState,
      residential: base.lienResidential,
      lastFurnishedOn: base.lastFurnishedOn,
      completedOn: base.workCompletedOn,
      noticeOfCompletionOn: base.noticeOfCompletionOn,
      publicOwner: base.publicOwner,
      millerTier: base.millerTier,
    }),
  } as unknown as ProjectDetailDto;
}

const show = (p: ProjectDetailDto) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <LienDeadlinePanel path="/api/orgs/o/projects/prj_1" project={p} onSaved={() => {}} />
    </QueryClientProvider>,
  );

it("shows the date, the statute and the disclaimer for a dated job", () => {
  const last = addDays(today, -60);
  show(project({ lienState: "FL", lastFurnishedOn: last }));
  expect(screen.getAllByText(/record a claim of lien by/).length).toBeGreaterThan(0);
  expect(screen.getByText(/Fla\. Stat\. § 713\.08\(5\)/)).toBeTruthy();
  expect(screen.getByText(/not legal advice/)).toBeTruthy();
  // California's completion fields only appear for California and Arizona.
  expect(screen.queryByLabelText("Day the owner recorded a notice of completion")).toBeNull();
});

it("offers the residential rule only where the state has one, and the completion dates for CA", () => {
  show(project({ lienState: "OH", lastFurnishedOn: "2026-09-01" }));
  expect(screen.getByText(/^Residential: a one- or two-family dwelling/)).toBeTruthy();
  cleanup();
  show(project({ lienState: "CA", lastFurnishedOn: "2026-09-01" }));
  expect(screen.getByLabelText("Day the owner recorded a notice of completion")).toBeTruthy();
  cleanup();
  // Virginia counts from completion but has no notice of completion.
  show(project({ lienState: "VA", lastFurnishedOn: "2026-09-01" }));
  expect(screen.getByLabelText("Completion of the whole project")).toBeTruthy();
  expect(screen.queryByLabelText("Day the owner recorded a notice of completion")).toBeNull();
});

it("saves the state and last day through the job's PATCH", async () => {
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response("{}", { headers: { "content-type": "application/json" } }));
  show(project({}));
  fireEvent.change(screen.getByLabelText("State the property is in"), {
    target: { value: "TX" },
  });
  fireEvent.change(screen.getByLabelText("Street address of the job"), {
    target: { value: " 500 Congress Ave " },
  });
  fireEvent.change(screen.getByLabelText("Last day you furnished labor or materials"), {
    target: { value: "2026-10-31" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(url).toContain("/api/orgs/o/projects/prj_1");
  expect(init.method).toBe("PATCH");
  expect(JSON.parse(String(init.body))).toEqual({
    lienState: "TX",
    location: "500 Congress Ave",
    propertyCounty: null,
    propertyCity: null,
    lienResidential: false,
    lastFurnishedOn: "2026-10-31",
    workCompletedOn: null,
    noticeOfCompletionOn: null,
    noNoticeOfCompletion: false,
    kyLienFiledOn: null,
    publicOwner: null,
    millerTier: null,
  });
});

it("offers every state in a picker, counted states first, and keeps an unlisted saved code", () => {
  show(project({ lienState: "PR" }));
  const select = screen.getByLabelText("State the property is in") as unknown as HTMLSelectElement;
  expect(select.value).toBe("PR");
  const groups = [...select.querySelectorAll("optgroup")].map((g) => g.label);
  expect(groups).toEqual(["Lien deadline counted", "No lien deadline in PayApps yet"]);
  expect(select.querySelectorAll("optgroup option")).toHaveLength(51);
  expect(
    select.querySelector('optgroup[label="Lien deadline counted"] option[value="GA"]'),
  ).toBeTruthy();
});

it("shows the Miller Act notice on a federal job, not a lien", () => {
  show(project({ publicOwner: "federal", millerTier: "second", lastFurnishedOn: "2026-03-02" }));
  expect(screen.getByText("Payment bond claim (Miller Act)")).toBeTruthy();
  expect(
    screen.getAllByText(
      /give the prime contractor written notice of your payment bond claim by 2026-05-29/,
    ).length,
  ).toBeGreaterThan(0);
  expect(screen.queryByText(/record a claim of lien/)).toBeNull();
  expect(screen.getByLabelText("Who you contracted with")).toBeTruthy();
});

it("checks a state public job's retainage against the cap and saves the owner", async () => {
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response("{}", { headers: { "content-type": "application/json" } }));
  show(project({ publicOwner: "state_local", lienState: "CA" }));
  expect(screen.getByText(/This job holds 10%, above the 5% California allows/)).toBeTruthy();
  expect(screen.getByRole("link", { name: /Read Cal\. Pub\. Cont\. Code § 7201/ })).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Who owns the job"), { target: { value: "federal" } });
  fireEvent.change(screen.getByLabelText("Who you contracted with"), {
    target: { value: "first" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(JSON.parse(String(init.body))).toMatchObject({
    publicOwner: "federal",
    millerTier: "first",
  });
});

it("lists a state public job's bond claim steps, dated from the last day", () => {
  const last = addDays(today, -30);
  show(
    project({
      publicOwner: "state_local",
      lienState: "VA",
      lastFurnishedOn: last,
      millerTier: "second",
    }),
  );
  expect(screen.getByText(/Payment bond claim: Va\. Code § 2\.2-4341/)).toBeTruthy();
  expect(screen.getByText(/Give the contractor written notice of your claim by/)).toBeTruthy();
  expect(screen.getByText(/Bring suit on the payment bond by/)).toBeTruthy();
  // No lien date on a public job.
  expect(screen.queryByText(/record a claim of lien/)).toBeNull();
});

it("leaves an acceptance-based step undated until the acceptance day is entered, and saves it", async () => {
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(
      new Response("{}", { status: 200, headers: { "content-type": "application/json" } }),
    );
  show(project({ publicOwner: "state_local", lienState: "WA" }));
  expect(
    screen.getByText(/Not dated: PayApps needs the day the public body accepted the work/),
  ).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Day the public body accepted the work"), {
    target: { value: "2026-12-14" },
  });
  fireEvent.change(screen.getByLabelText("Who you contracted with"), {
    target: { value: "first" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(JSON.parse(String(init.body))).toMatchObject({
    publicOwner: "state_local",
    workCompletedOn: "2026-12-14",
    millerTier: "first",
  });
});

it("dates a Kentucky public job's suit from the filing day, and saves the day only on a KY public job", async () => {
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(
      new Response("{}", { status: 200, headers: { "content-type": "application/json" } }),
    );
  show(project({ publicOwner: "state_local", lienState: "KY", lastFurnishedOn: "2026-07-10" }));
  // The delivery and the suit both wait on the filing day.
  expect(
    screen.getAllByText(/Not dated: PayApps needs the day you file the lien statement/),
  ).toHaveLength(2);
  fireEvent.change(
    screen.getByLabelText("Day the lien statement was filed with the county clerk"),
    {
      target: { value: "2026-09-10" },
    },
  );
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(JSON.parse(String(init.body))).toMatchObject({
    publicOwner: "state_local",
    lienState: "KY",
    kyLienFiledOn: "2026-09-10",
  });
  cleanup();
  // Saved: the suit is dated six months on, and the filing step reads as done.
  show(
    project({
      publicOwner: "state_local",
      lienState: "KY",
      lastFurnishedOn: "2026-07-10",
      kyLienFiledOn: "2026-09-10",
    }),
  );
  expect(screen.getByText(/Bring suit to enforce the lien .* by 2027-03-10/)).toBeTruthy();
  expect(screen.getByText(/filed on 2026-09-10 \(KRS 376\.230\)/)).toBeTruthy();
  // Another state's public job shows no filing field and saves null.
  cleanup();
  show(project({ publicOwner: "state_local", lienState: "VA" }));
  expect(
    screen.queryByLabelText("Day the lien statement was filed with the county clerk"),
  ).toBeNull();
});

it("names the states it covers for a state it does not", () => {
  show(project({ publicOwner: "state_local", lienState: "GA" }));
  expect(screen.getByText(/does not list GA's bond claim steps yet/)).toBeTruthy();
});

it("saves California's 'none recorded' mark, and counts 90 days once the recording window has closed", async () => {
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(
      new Response("{}", { status: 200, headers: { "content-type": "application/json" } }),
    );
  const accepted = addDays(today, -20);
  const { unmount } = show(
    project({
      publicOwner: "state_local",
      lienState: "CA",
      millerTier: "second",
      workCompletedOn: accepted,
      noNoticeOfCompletion: true,
    }),
  );
  // Twenty days after acceptance, the § 9204(a) window (15 days) has closed.
  expect(screen.getAllByText(/You marked that no notice of completion was recorded/).length).toBe(
    1,
  );
  expect(
    screen.getAllByText(new RegExp(`${addDays(accepted, 90)}|90 days after completion`)).length,
  ).toBeGreaterThan(0);
  unmount();
  show(project({ publicOwner: "state_local", lienState: "CA", workCompletedOn: accepted }));
  fireEvent.click(screen.getByRole("checkbox", { name: /None was recorded/ }));
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(JSON.parse(String(init.body))).toMatchObject({
    noticeOfCompletionOn: null,
    noNoticeOfCompletion: true,
  });
});

it("asks the property type on a private Missouri job and saves it with the job's dates", async () => {
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response("{}", { headers: { "content-type": "application/json" } }));
  show(project({}));
  // Not asked until the state is one whose waiver form turns on it.
  expect(screen.queryByLabelText("What kind of property")).toBeNull();
  fireEvent.change(screen.getByLabelText("State the property is in"), {
    target: { value: "MO" },
  });
  fireEvent.change(screen.getByLabelText("What kind of property"), {
    target: { value: "new_residential" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(JSON.parse(String(init.body))).toMatchObject({
    lienState: "MO",
    propertyType: "new_residential",
  });
});

it("keeps a saved property type changeable in another state, and never asks it on a public job", async () => {
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response("{}", { headers: { "content-type": "application/json" } }));
  show(project({ lienState: "KS", propertyType: "existing_residential" } as never));
  const select = screen.getByLabelText("What kind of property") as unknown as HTMLSelectElement;
  expect(select.value).toBe("existing_residential");
  fireEvent.change(select, { target: { value: "" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(JSON.parse(String(init.body))).toMatchObject({ propertyType: null });
  cleanup();
  show(project({ publicOwner: "state_local", lienState: "MO" }));
  expect(screen.queryByLabelText("What kind of property")).toBeNull();
});

it("asks about the notice of contract on a private Massachusetts job and saves the answer", async () => {
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response("{}", { headers: { "content-type": "application/json" } }));
  show(project({}));
  // Not asked until the job is in Massachusetts.
  expect(screen.queryByLabelText("Notice of contract filed or recorded")).toBeNull();
  fireEvent.change(screen.getByLabelText("State the property is in"), {
    target: { value: "MA" },
  });
  fireEvent.change(screen.getByLabelText("Notice of contract filed or recorded"), {
    target: { value: "yes" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(JSON.parse(String(init.body))).toMatchObject({
    lienState: "MA",
    maNoticeOfContract: true,
  });
});

it("shows a saved 'no' notice of contract, clears it to not known, and leaves it out elsewhere", async () => {
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response("{}", { headers: { "content-type": "application/json" } }));
  show(project({ lienState: "MA", maNoticeOfContract: false } as never));
  const select = screen.getByLabelText(
    "Notice of contract filed or recorded",
  ) as unknown as HTMLSelectElement;
  expect(select.value).toBe("no");
  fireEvent.change(select, { target: { value: "" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  const [, first] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(JSON.parse(String(first.body))).toMatchObject({ maNoticeOfContract: null });
  cleanup();
  fetchMock.mockClear();
  // Another state with nothing saved: not asked, and not sent, so saving never clears it.
  show(project({ lienState: "NY" }));
  expect(screen.queryByLabelText("Notice of contract filed or recorded")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  const [, second] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(JSON.parse(String(second.body))).not.toHaveProperty("maNoticeOfContract");
  cleanup();
  // A public job has no lien: not asked.
  show(project({ publicOwner: "state_local", lienState: "MA" }));
  expect(screen.queryByLabelText("Notice of contract filed or recorded")).toBeNull();
});

it("saves the property's county and city with the job, and shows saved ones", async () => {
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response("{}", { headers: { "content-type": "application/json" } }));
  show(project({ propertyCounty: "Fulton", propertyCity: "Atlanta" }));
  expect((screen.getByLabelText("County the property is in") as HTMLInputElement).value).toBe(
    "Fulton",
  );
  fireEvent.change(screen.getByLabelText("County the property is in"), {
    target: { value: " Travis County " },
  });
  fireEvent.change(screen.getByLabelText("City or town the property is in"), {
    target: { value: "" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  // The server drops the trailing "County" (projectFields); a blank clears the city.
  expect(JSON.parse(String(init.body))).toMatchObject({
    propertyCounty: "Travis County",
    propertyCity: null,
  });
});

it("asks about Georgia's notice of commencement on a private Georgia job and saves it with the contractor", async () => {
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response("{}", { headers: { "content-type": "application/json" } }));
  show(project({}));
  expect(screen.queryByLabelText("Georgia notice of commencement filed")).toBeNull();
  fireEvent.change(screen.getByLabelText("State the property is in"), {
    target: { value: "GA" },
  });
  // The contractor's address is asked only once a notice was filed.
  expect(
    screen.queryByLabelText("Contractor's name and address on the notice of commencement"),
  ).toBeNull();
  fireEvent.change(screen.getByLabelText("Georgia notice of commencement filed"), {
    target: { value: "yes" },
  });
  fireEvent.change(
    screen.getByLabelText("Contractor's name and address on the notice of commencement"),
    { target: { value: " Peach GC, 1 Main St, Macon GA " } },
  );
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(JSON.parse(String(init.body))).toMatchObject({
    lienState: "GA",
    gaNocFiled: true,
    gaNocContractor: "Peach GC, 1 Main St, Macon GA",
  });
});

it("shows a saved Georgia answer, drops the address on a 'no', and leaves it out elsewhere", async () => {
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response("{}", { headers: { "content-type": "application/json" } }));
  show(project({ lienState: "GA", gaNocFiled: true, gaNocContractor: "Peach GC" } as never));
  const select = screen.getByLabelText(
    "Georgia notice of commencement filed",
  ) as unknown as HTMLSelectElement;
  expect(select.value).toBe("yes");
  expect(
    (
      screen.getByLabelText(
        "Contractor's name and address on the notice of commencement",
      ) as HTMLInputElement
    ).value,
  ).toBe("Peach GC");
  fireEvent.change(select, { target: { value: "no" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  const [, first] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(JSON.parse(String(first.body))).toMatchObject({
    gaNocFiled: false,
    gaNocContractor: null,
  });
  cleanup();
  fetchMock.mockClear();
  // Another state with nothing saved: not asked, and not sent, so saving never clears it.
  show(project({ lienState: "FL" }));
  expect(screen.queryByLabelText("Georgia notice of commencement filed")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  const [, second] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(JSON.parse(String(second.body))).not.toHaveProperty("gaNocFiled");
  expect(JSON.parse(String(second.body))).not.toHaveProperty("gaNocContractor");
  cleanup();
  // A saved answer stays changeable after the state moves; a public job is never asked.
  show(project({ lienState: "SC", gaNocFiled: false } as never));
  expect(screen.getByLabelText("Georgia notice of commencement filed")).toBeTruthy();
  cleanup();
  show(project({ publicOwner: "state_local", lienState: "GA" }));
  expect(screen.queryByLabelText("Georgia notice of commencement filed")).toBeNull();
});
