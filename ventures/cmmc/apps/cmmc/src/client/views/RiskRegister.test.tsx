// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { OrgInfo } from "../lib/types";
import { type RiskItem, RiskRegisterCard, type RiskResponse } from "./RiskRegister";

const info = (quality: boolean, role: OrgInfo["role"] = "owner"): OrgInfo =>
  ({
    org: { id: "org_1", name: "Acme" },
    role,
    profile: { targetLevel: 2 },
    plan: { key: quality ? "quality" : "level2", name: "Plan", level2: true, quality },
  }) as unknown as OrgInfo;

const item = (p: Partial<RiskItem>): RiskItem => ({
  id: "rsk_1",
  ref: "RISK-001",
  kind: "risk",
  scope: "quality",
  title: "Single source for 17-4 bar",
  description: "",
  area: "Purchasing",
  owner: "Dana",
  likelihood: 3,
  impact: 4,
  treatment: "reduce",
  action: "Qualify a second mill",
  dueOn: "2027-02-01",
  doneOn: null,
  effect: "",
  residualLikelihood: null,
  residualImpact: null,
  assessedOn: "2026-11-01",
  reviewMonths: 12,
  caRef: "",
  closedOn: null,
  notes: "",
  score: 12,
  level: "high",
  residualScore: null,
  nextReviewOn: "2027-11-01",
  check: "underway",
  checkText: "Action under way",
  ...p,
});

const heat = Array.from({ length: 5 }, () => [0, 0, 0, 0, 0]);
(heat[3] as number[])[2] = 1;
(heat[4] as number[])[3] = 1;

const response: RiskResponse = {
  today: "2026-12-06",
  nextRef: "RISK-003",
  summary: {
    total: 2,
    open: 2,
    openRisks: 2,
    openOpportunities: 0,
    byLevel: { low: 0, medium: 0, high: 1, very_high: 1 },
    byCheck: {
      noAction: 0,
      noOwner: 0,
      overdue: 0,
      reviewDue: 1,
      noEffect: 0,
      underway: 1,
      inHand: 0,
      accepted: 0,
      closed: 0,
    },
    problems: 1,
    heat,
    reviewSoon: 0,
    nextReviewOn: "2025-12-01",
    lastCyberAssessedOn: "2024-12-01",
    cyberOpen: 1,
  },
  items: [
    item({
      id: "rsk_2",
      ref: "RISK-002",
      title: "Laptop with drawings lost",
      scope: "cyber",
      likelihood: 4,
      impact: 5,
      score: 20,
      level: "very_high",
      assessedOn: "2024-12-01",
      nextReviewOn: "2025-12-01",
      check: "reviewDue",
      checkText: "Re-assess it: the review date has passed",
    }),
    item({}),
  ],
};

function setup(quality: boolean, role: OrgInfo["role"] = "owner") {
  const calls: { url: string; method: string; body: unknown }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
      const method = init?.method ?? "GET";
      if (method !== "GET") {
        calls.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : null });
        return ok({ id: "rsk_3" });
      }
      if (url.endsWith("/risks")) return ok(response);
      return new Response("{}", { status: 404 });
    }),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RiskRegisterCard orgId="org_1" info={info(quality, role)} onUpgrade={() => {}} />
    </QueryClientProvider>,
  );
  return { calls };
}

afterEach(() => vi.unstubAllGlobals());

describe("RiskRegisterCard", () => {
  it("shows the counts, the grid, the bands and the first thing to do", async () => {
    setup(true);
    await screen.findByTestId("risk-register");
    expect(screen.getByTestId("risk-summary").textContent).toContain(
      "2 open risks (1 very high, 1 high), 0 open opportunities. 1 need action.",
    );
    expect(screen.getByTestId("risk-summary").textContent).toContain(
      "Cyber risks last assessed 2024-12-01.",
    );
    expect(screen.getByTestId("risk-heat")).toBeTruthy();
    expect(screen.getByText("20 Very high")).toBeTruthy();
    expect(screen.getByText("Re-assess it: the review date has passed")).toBeTruthy();
    expect(screen.getByText(/3\.11\.1\[a\]/)).toBeTruthy();
  });

  it("adds a risk with the dates and number left to the server's defaults", async () => {
    const { calls } = setup(true);
    fireEvent.click(await screen.findByRole("button", { name: "Add a risk or opportunity" }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Key machinist retires" } });
    fireEvent.change(screen.getByLabelText("Likelihood"), { target: { value: "4" } });
    fireEvent.change(screen.getByLabelText("Impact"), { target: { value: "5" } });
    expect(screen.getByText("Score 20: Very high.")).toBeTruthy();
    // The effect is asked for only once the action is done.
    expect(screen.queryByLabelText(/Did it work/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Add to register" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.body).toMatchObject({
      title: "Key machinist retires",
      likelihood: 4,
      impact: 5,
      kind: "risk",
      treatment: "reduce",
      assessedOn: "2026-12-06",
      dueOn: null,
      residualLikelihood: null,
    });
    expect((calls[0]?.body as { ref?: string } | undefined)?.ref).toBeUndefined();
  });

  it("switches an opportunity's treatment to pursue", async () => {
    setup(true);
    fireEvent.click(await screen.findByRole("button", { name: "Add a risk or opportunity" }));
    fireEvent.change(screen.getByLabelText("Kind"), { target: { value: "opportunity" } });
    expect((screen.getByLabelText("Treatment") as unknown as HTMLSelectElement).value).toBe(
      "pursue",
    );
  });

  it("marks a row re-assessed today", async () => {
    const { calls } = setup(true);
    fireEvent.click(await screen.findByRole("button", { name: "Re-assessed today" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({
      url: "/api/orgs/org_1/risks/rsk_2",
      method: "PATCH",
      body: { assessedOn: "2026-12-06" },
    });
  });

  it("says the plan when recording is not on it", async () => {
    setup(false);
    fireEvent.click(await screen.findByRole("button", { name: "Add a risk or opportunity" }));
    expect(screen.getByText(/part of the Level 2 \+ Quality plan/)).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "Add to register" }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(screen.queryByRole("button", { name: "Re-assessed today" })).toBeNull();
  });

  it("shows viewers the register without the form, Edit or Delete", async () => {
    setup(true, "viewer");
    await screen.findByTestId("risk-register");
    expect(screen.queryByRole("button", { name: "Add a risk or opportunity" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  });
});
