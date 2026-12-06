// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { OrgInfo } from "../lib/types";
import { type FaiResponse, FirstArticlesCard } from "./FirstArticles";

const info = (quality: boolean, role: OrgInfo["role"] = "owner"): OrgInfo =>
  ({
    org: { id: "org_1", name: "Acme" },
    role,
    profile: { targetLevel: 2 },
    plan: { key: quality ? "quality" : "level2", name: "Plan", level2: true, quality },
  }) as unknown as OrgInfo;

const base = {
  partName: "Bracket",
  serial: "SN 1",
  customer: "Prime Co",
  jobRef: "PO 7731",
  kind: "full" as const,
  basedOn: "",
  characteristics: 42,
  ncrRef: "",
  approval: "not_required" as const,
  approvedOn: null,
  inspector: "Dana",
  notes: "",
};

const response: FaiResponse = {
  today: "2026-12-02",
  nextRef: "FAI-003",
  summary: {
    total: 2,
    parts: 2,
    current: 1,
    byCheck: {
      superseded: 0,
      noNcr: 1,
      rerunDue: 0,
      customerRejected: 0,
      noBasis: 0,
      open: 0,
      awaiting: 0,
      current: 1,
    },
    problems: 1,
    characteristics: 84,
    rejectedCharacteristics: 2,
    firstPassPercent: 50,
  },
  parts: [
    {
      partNumber: "2200",
      revision: "A",
      partName: "Bracket",
      latestRef: "FAI-002",
      latestOn: "2026-11-20",
      check: "noNcr",
      count: 1,
    },
    {
      partNumber: "1042-A",
      revision: "C",
      partName: "Bracket",
      latestRef: "FAI-001",
      latestOn: "2026-11-01",
      check: "current",
      count: 1,
    },
  ],
  items: [
    {
      ...base,
      id: "fai_2",
      ref: "FAI-002",
      partNumber: "2200",
      revision: "A",
      reason: "new_part",
      startedOn: "2026-11-20",
      completedOn: "2026-11-21",
      rejectedCount: 2,
      result: "rejected",
      check: "noNcr",
      checkText: "Rejected with no NCR number",
    },
    {
      ...base,
      id: "fai_1",
      ref: "FAI-001",
      partNumber: "1042-A",
      revision: "C",
      reason: "new_part",
      startedOn: "2026-11-01",
      completedOn: "2026-11-03",
      rejectedCount: 0,
      result: "accepted",
      check: "current",
      checkText: "Current for this revision",
    },
  ],
};

function setup(quality: boolean, role: OrgInfo["role"] = "owner") {
  const posts: unknown[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
      if (url.endsWith("/first-articles") && init?.method === "POST") {
        posts.push(JSON.parse(String(init.body)));
        return ok({ id: "fai_3" });
      }
      if (url.endsWith("/first-articles")) return ok(response);
      return new Response("{}", { status: 404 });
    }),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <FirstArticlesCard orgId="org_1" info={info(quality, role)} onUpgrade={() => {}} />
    </QueryClientProvider>,
  );
  return { posts };
}

afterEach(() => vi.unstubAllGlobals());

describe("FirstArticlesCard", () => {
  it("shows each revision's status and each first article's check", async () => {
    setup(true);
    await screen.findByTestId("first-articles");
    expect(screen.getByTestId("fai-parts").textContent).toContain("Current for this revision");
    expect(screen.getAllByText("Rejected with no NCR number")).toHaveLength(2);
    expect(screen.getByTestId("fai-summary").textContent).toContain(
      "1 of 2 part revisions with a current first article.",
    );
    expect(screen.getByText("1 need action.")).toBeTruthy();
  });

  it("records a first article with blank dates as null, counts as numbers, the number left to the server", async () => {
    const { posts } = setup(true);
    fireEvent.click(await screen.findByRole("button", { name: "Record a first article" }));
    fireEvent.change(screen.getByLabelText("Part number"), { target: { value: "3300" } });
    fireEvent.change(screen.getByLabelText(/^Revision/), { target: { value: "B" } });
    fireEvent.change(screen.getByLabelText(/^Characteristics/), { target: { value: "17" } });
    fireEvent.click(screen.getByRole("button", { name: "Record first article" }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({
      partNumber: "3300",
      revision: "B",
      startedOn: "2026-12-02",
      completedOn: null,
      approvedOn: null,
      characteristics: 17,
      rejectedCount: 0,
      result: "open",
      kind: "full",
      reason: "new_part",
    });
    expect((posts[0] as { ref?: string }).ref).toBeUndefined();
  });

  it("says the plan when recording is not on it", async () => {
    setup(false);
    fireEvent.click(await screen.findByRole("button", { name: "Record a first article" }));
    expect(screen.getByText(/part of the Level 2 \+ Quality plan/)).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "Record first article" }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("shows viewers the log without the form or Delete", async () => {
    setup(true, "viewer");
    await screen.findByTestId("first-articles");
    expect(screen.queryByRole("button", { name: "Record a first article" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
  });
});
