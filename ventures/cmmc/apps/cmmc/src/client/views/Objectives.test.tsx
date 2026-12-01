// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { lastMonth, type ObjectiveItem, ObjectivesCard } from "./Objectives";

const otd: ObjectiveItem = {
  id: "qob_1",
  title: "On-time delivery",
  measure: "Orders shipped by the promised date / orders shipped",
  unit: "%",
  direction: "at_least",
  target: 95,
  owner: "Dana",
  startMonth: "2026-01",
  retiredOn: null,
  feed: "manual",
  results: [{ month: "2026-10", value: 93, note: "" }],
  standing: {
    met: 0,
    recorded: 1,
    missing: ["2026-09"],
    latest: { month: "2026-10", value: 93, note: "", met: false },
    missedRun: ["2026-10"],
    correctiveActionRef: null,
  },
};

const twoMissed: ObjectiveItem = {
  ...otd,
  results: [
    { month: "2026-09", value: 91, note: "" },
    { month: "2026-10", value: 93, note: "" },
  ],
  standing: { ...otd.standing, recorded: 2, missing: [], missedRun: ["2026-09", "2026-10"] },
};

function setup(canRecord: boolean, items: ObjectiveItem[] = [otd]) {
  const calls: { url: string; method: string; body: unknown }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
      if (init?.method && init.method !== "GET") {
        calls.push({
          url,
          method: init.method,
          body: init.body ? JSON.parse(String(init.body)) : null,
        });
        return ok(otd);
      }
      if (url.endsWith("/quality-objectives")) return ok({ today: "2026-11-28", items });
      return new Response("{}", { status: 404 });
    }),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ObjectivesCard orgId="org_1" canRecord={canRecord} />
    </QueryClientProvider>,
  );
  return { calls };
}

afterEach(() => vi.unstubAllGlobals());

describe("ObjectivesCard", () => {
  it("defaults a result to last month, across a year end", () => {
    expect(lastMonth("2026-11-28")).toBe("2026-10");
    expect(lastMonth("2027-01-03")).toBe("2026-12");
  });

  it("shows the target and standing and records last month's result", async () => {
    const { calls } = setup(true);
    expect(await screen.findByText(/at least 95%/)).toBeTruthy();
    expect(screen.getByText(/latest 2026-10: 93%, short of the target/)).toBeTruthy();
    fireEvent.click(screen.getByText("Record a month"));
    fireEvent.change(screen.getByLabelText("Result (%)"), { target: { value: "96.5" } });
    fireEvent.click(screen.getByText("Save"));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({
      url: "/api/orgs/org_1/quality-objectives/qob_1/results/2026-10",
      method: "PUT",
      body: { value: 96.5, note: "" },
    });
  });

  it("adds an objective", async () => {
    const { calls } = setup(true, []);
    expect(await screen.findByText(/No objectives yet/)).toBeTruthy();
    fireEvent.click(screen.getByText("Add an objective"));
    fireEvent.change(screen.getByLabelText("Objective"), { target: { value: "Scrap" } });
    fireEvent.change(screen.getByLabelText("How it is measured"), {
      target: { value: "Scrapped parts / parts made" },
    });
    fireEvent.change(screen.getByLabelText("Target is"), { target: { value: "at_most" } });
    fireEvent.change(screen.getByLabelText("Target"), { target: { value: "2" } });
    fireEvent.click(screen.getByText("Add objective"));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.body).toMatchObject({
      title: "Scrap",
      direction: "at_most",
      target: 2,
      unit: "%",
      startMonth: "2026-01",
    });
  });

  it("adds an objective that fills from the NCR log, with the log's measure and unit", async () => {
    const { calls } = setup(true, []);
    await screen.findByText(/No objectives yet/);
    fireEvent.click(screen.getByText("Add an objective"));
    fireEvent.change(screen.getByLabelText(/Results come from/), {
      target: { value: "ncr_cost" },
    });
    fireEvent.change(screen.getByLabelText("Objective"), { target: { value: "Scrap cost" } });
    fireEvent.change(screen.getByLabelText("Target"), { target: { value: "500" } });
    fireEvent.click(screen.getByText("Add objective"));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.body).toMatchObject({
      title: "Scrap cost",
      feed: "ncr_cost",
      direction: "at_most",
      unit: "",
      measure: "Cost recorded on NCRs found in the month, in the shop's currency",
      target: 500,
    });
  });

  it("shows a fed objective's months without the typing form, and switches it back", async () => {
    const fed: ObjectiveItem = { ...otd, feed: "ncr_count", unit: "NCRs" };
    const { calls } = setup(true, [fed]);
    expect(await screen.findByText(/Fills itself from the NCR log/)).toBeTruthy();
    fireEvent.click(screen.getByText("Results"));
    expect(screen.queryByText("Save")).toBeNull();
    expect(screen.queryByText("Remove")).toBeNull();
    vi.stubGlobal("confirm", () => true);
    fireEvent.change(screen.getByLabelText(/Results come from/), { target: { value: "manual" } });
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({
      url: "/api/orgs/org_1/quality-objectives/qob_1",
      method: "PATCH",
      body: { feed: "manual" },
    });
  });

  it("offers a corrective action only after two months missed running", async () => {
    setup(true);
    await screen.findByText(/at least 95%/);
    expect(screen.queryByText("Raise a corrective action")).toBeNull();
  });

  it("raises a corrective action on two months missed running", async () => {
    const { calls } = setup(true, [twoMissed]);
    expect(await screen.findByText(/Missed 2 months running \(2026-09, 2026-10\)/)).toBeTruthy();
    fireEvent.click(screen.getByText("Raise a corrective action"));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({
      url: "/api/orgs/org_1/quality-objectives/qob_1/corrective-action",
      method: "POST",
    });
  });

  it("shows the linked action instead of the button once raised", async () => {
    const linked: ObjectiveItem = {
      ...twoMissed,
      results: [
        { month: "2026-09", value: 91, note: "" },
        { month: "2026-10", value: 93, note: "", correctiveActionRef: "CA-0004" },
      ],
      standing: { ...twoMissed.standing, correctiveActionRef: "CA-0004" },
    };
    setup(true, [linked]);
    expect(await screen.findByText(/Corrective action CA-0004 raised/)).toBeTruthy();
    expect(screen.queryByText("Raise a corrective action")).toBeNull();
  });

  it("is read only without the right to record", async () => {
    setup(false, [twoMissed]);
    fireEvent.click(await screen.findByText("Results"));
    expect(screen.queryByText("Raise a corrective action")).toBeNull();
    expect(screen.queryByText("Save")).toBeNull();
    expect(screen.queryByText("Retire")).toBeNull();
    expect(screen.queryByText("Add an objective")).toBeNull();
  });
});
