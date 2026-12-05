// @vitest-environment happy-dom
// A change order's delay backup: the days with a recorded delay in the picked part of the log, and
// "Ask for N calendar days" setting the change order's requested time through PUT .../schedule only
// when clicked. A date with two reports counts once; an approved change order gets no button.
import type { DelayLogDto, ProjectDetailDto } from "@shared/api/types";
import { delayLog } from "@shared/schedule-delays";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DelayBackup } from "../../src/client/components/schedule-delays";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const activities = [
  { id: "a1", number: 1, name: "Underground", startOn: "2026-11-02", finishOn: "2026-11-20" },
  { id: "a2", number: 2, name: "Rough-in", startOn: "2026-11-02", finishOn: "2026-11-20" },
];
const rep = (id: string, reportDate: string, delayHours: number, delayActivityId: string) => ({
  id,
  reportDate,
  delayHours,
  delays: "Waiting on the GC",
  weather: null,
  delayActivityId,
});
const log: DelayLogDto = {
  ...delayLog(
    [
      rep("r1", "2026-11-05", 4, "a1"),
      rep("r2", "2026-11-06", 8, "a1"),
      rep("r3", "2026-11-06", 2, "a2"),
      rep("r4", "2026-11-10", 8, "a2"),
    ],
    activities,
  ),
  projectName: "Harbor Clinic",
  activities: [],
  canEdit: true,
};

function mount(scheduleDays: number | null, onScheduleSet?: (p: ProjectDetailDto) => void) {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
    Response.json(init?.method === "PUT" ? { id: "prj_1" } : log),
  );
  vi.stubGlobal("fetch", fetchMock);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DelayBackup
        projectBase="/api/orgs/o/projects/prj_1"
        base="/api/orgs/o/projects/prj_1/change-orders/co_1"
        scheduleDays={scheduleDays}
        onScheduleSet={onScheduleSet}
      />
    </QueryClientProvider>,
  );
  return fetchMock;
}

it("counts each date once and sets the requested time only on a click", async () => {
  const set = vi.fn();
  const fetchMock = mount(null, set);
  await screen.findByText(/3 days with a recorded delay, 2026-11-05 to 2026-11-10/);
  expect(fetchMock.mock.calls.some(([, i]) => i?.method === "PUT")).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Ask for 3 calendar days" }));
  await waitFor(() => expect(set).toHaveBeenCalledWith({ id: "prj_1" }));
  const put = fetchMock.mock.calls.find(([, i]) => i?.method === "PUT");
  expect(put?.[0]).toBe("/api/orgs/o/projects/prj_1/change-orders/co_1/schedule");
  expect(JSON.parse(String(put?.[1]?.body))).toEqual({ scheduleDays: 3 });
});

it("follows the picked activity and says when the time already matches", async () => {
  mount(2, vi.fn());
  await screen.findByText(/3 days with a recorded delay/);
  fireEvent.change(screen.getByLabelText("Delays on"), { target: { value: "a1" } });
  await screen.findByText(/2 days with a recorded delay, 2026-11-05 to 2026-11-06/);
  expect(screen.getByText("The change order asks for that many calendar days.")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Delays on"), { target: { value: "" } });
  expect(
    await screen.findByRole("button", { name: "Ask for 3 calendar days (now 2)" }),
  ).toBeTruthy();
});

it("shows the count but no button without a way to set the time (an approved change order)", async () => {
  mount(null);
  await screen.findByText(/3 days with a recorded delay/);
  expect(screen.queryByRole("button", { name: /Ask for/ })).toBeNull();
});
