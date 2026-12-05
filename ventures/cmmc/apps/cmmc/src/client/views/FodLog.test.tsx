// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { OrgInfo } from "../lib/types";
import { FodLogCard, type FodResponse } from "./FodLog";

const info = (quality: boolean, role: OrgInfo["role"] = "owner"): OrgInfo =>
  ({
    org: { id: "org_1", name: "Acme" },
    role,
    profile: { targetLevel: 2 },
    plan: { key: quality ? "quality" : "level2", name: "Plan", level2: true, quality },
  }) as unknown as OrgInfo;

const response: FodResponse = {
  today: "2026-12-05",
  nextRef: "FOD-003",
  summary: {
    total: 2,
    open: 1,
    byCheck: { missing: 1, noNcr: 0, noAction: 0, open: 0, clear: 1, closed: 0 },
    problems: 1,
    last30: 1,
    finds365: 1,
    affected365: 0,
    areas: [
      {
        area: "Deburr bench",
        lastOn: "2026-10-20",
        daysSince: 46,
        checks: 1,
        finds: 0,
        stale: true,
      },
      { area: "Assembly", lastOn: "2026-11-30", daysSince: 5, checks: 1, finds: 1, stale: false },
    ],
  },
  items: [
    {
      id: "fod_2",
      ref: "FOD-002",
      on: "2026-11-30",
      kind: "lost_item",
      area: "Assembly",
      by: "J. Ortiz",
      result: "missing",
      what: "Torque bit from shadow board 2",
      partRef: "",
      productAffected: false,
      action: "",
      ncrRef: "",
      resolvedOn: null,
      notes: "",
      check: "missing",
      checkText: "Still missing: search, and hold the work it may be in",
    },
    {
      id: "fod_1",
      ref: "FOD-001",
      on: "2026-10-20",
      kind: "walk",
      area: "Deburr bench",
      by: "",
      result: "clear",
      what: "",
      partRef: "",
      productAffected: false,
      action: "",
      ncrRef: "",
      resolvedOn: null,
      notes: "",
      check: "clear",
      checkText: "Clear",
    },
  ],
};

function setup(quality: boolean, role: OrgInfo["role"] = "owner") {
  const posts: unknown[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
      if (url.endsWith("/fod-log") && init?.method === "POST") {
        posts.push(JSON.parse(String(init.body)));
        return ok({ id: "fod_3" });
      }
      if (url.endsWith("/fod-log")) return ok(response);
      return new Response("{}", { status: 404 });
    }),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <FodLogCard orgId="org_1" info={info(quality, role)} onUpgrade={() => {}} />
    </QueryClientProvider>,
  );
  return { posts };
}

afterEach(() => vi.unstubAllGlobals());

describe("FodLogCard", () => {
  it("shows the first thing to do, the counts and areas not checked lately", async () => {
    setup(true);
    await screen.findByTestId("fod-log");
    expect(screen.getByText("Still missing: search, and hold the work it may be in")).toBeTruthy();
    expect(screen.getByText("1 need action.")).toBeTruthy();
    expect(screen.getByText("2026-10-20 (46 d ago)")).toBeTruthy();
    expect(screen.getByText(/1 area not checked in over 30 days/)).toBeTruthy();
  });

  it("logs a clear walk with the date and number left to the server's defaults", async () => {
    const { posts } = setup(true);
    fireEvent.click(await screen.findByRole("button", { name: "Log a FOD check" }));
    fireEvent.change(screen.getByLabelText("Area"), { target: { value: "Cell 3" } });
    // A clear check asks nothing about finds.
    expect(screen.queryByLabelText("What was found")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Log check" }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({
      on: "2026-12-05",
      kind: "walk",
      area: "Cell 3",
      result: "clear",
      productAffected: false,
      resolvedOn: null,
    });
    expect((posts[0] as { ref?: string }).ref).toBeUndefined();
  });

  it("starts a lost item as missing and asks for the NCR once a part is reached", async () => {
    const { posts } = setup(true);
    fireEvent.click(await screen.findByRole("button", { name: "Log a FOD check" }));
    fireEvent.change(screen.getByLabelText("Kind"), { target: { value: "lost_item" } });
    expect((screen.getByLabelText("Result") as unknown as HTMLSelectElement).value).toBe("missing");
    fireEvent.change(screen.getByLabelText("Area"), { target: { value: "Assembly" } });
    fireEvent.change(screen.getByLabelText("What is missing"), {
      target: { value: "Safety wire pliers" },
    });
    expect(screen.queryByLabelText(/^NCR/)).toBeNull();
    fireEvent.click(screen.getByLabelText(/It reached a part/));
    fireEvent.change(screen.getByLabelText(/^NCR/), { target: { value: "NCR-0042" } });
    fireEvent.click(screen.getByRole("button", { name: "Log check" }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({
      kind: "lost_item",
      result: "missing",
      what: "Safety wire pliers",
      productAffected: true,
      ncrRef: "NCR-0042",
    });
  });

  it("opens the form on an area from the area list", async () => {
    setup(true);
    await screen.findByTestId("fod-areas");
    fireEvent.click(screen.getAllByRole("button", { name: "Log a check" })[0] as HTMLElement);
    expect((screen.getByLabelText("Area") as HTMLInputElement).value).toBe("Deburr bench");
  });

  it("says the plan when recording is not on it", async () => {
    setup(false);
    fireEvent.click(await screen.findByRole("button", { name: "Log a FOD check" }));
    expect(screen.getByText(/part of the Level 2 \+ Quality plan/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Log check" }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it("shows viewers the log without the form or Delete", async () => {
    setup(true, "viewer");
    await screen.findByTestId("fod-log");
    expect(screen.queryByRole("button", { name: "Log a FOD check" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Log a check" })).toBeNull();
  });
});
