// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { OrgInfo } from "../lib/types";
import { type SuspectItem, SuspectPartsCard, type SuspectResponse } from "./SuspectParts";

const info = (quality: boolean, role: OrgInfo["role"] = "owner"): OrgInfo =>
  ({
    org: { id: "org_1", name: "Acme" },
    role,
    profile: { targetLevel: 2 },
    plan: { key: quality ? "quality" : "level2", name: "Plan", level2: true, quality },
  }) as unknown as OrgInfo;

const response: SuspectResponse = {
  today: "2026-11-26",
  nextRef: "CF-002",
  summary: {
    total: 1,
    open: 1,
    byCheck: {
      notHeld: 0,
      returned: 0,
      noticeLate: 0,
      gidepLate: 0,
      due: 1,
      waiting: 0,
      closed: 0,
    },
    dueSoon: 1,
    problems: 1,
  },
  items: [
    {
      id: "cfp_1",
      ref: "CF-001",
      awareOn: "2026-10-01",
      item: "17-4 PH bar 1 in",
      supplier: "Broker Co",
      poRef: "PO 1042",
      lot: "H12345",
      quantity: "12 ft",
      electronic: false,
      howFound: "receiving",
      why: "Heat number does not match the cert",
      quarantine: "MRB cage",
      notifiedOn: null,
      gidepOn: null,
      noGidepReason: "",
      instructions: "",
      authentic: "pending",
      disposition: null,
      closedOn: null,
      notes: "",
      reportBy: "2026-11-30",
      check: "due",
      checkText: "Notice and GIDEP report still to send",
    },
  ],
};

function setup(quality: boolean, role: OrgInfo["role"] = "owner") {
  const posts: unknown[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
      if (url.endsWith("/suspect-parts") && init?.method === "POST") {
        posts.push(JSON.parse(String(init.body)));
        return ok({ id: "cfp_2" });
      }
      if (url.endsWith("/suspect-parts")) return ok(response);
      return new Response("{}", { status: 404 });
    }),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SuspectPartsCard orgId="org_1" info={info(quality, role)} onUpgrade={() => {}} />
    </QueryClientProvider>,
  );
  return { posts };
}

afterEach(() => vi.unstubAllGlobals());

describe("SuspectPartsCard", () => {
  it("shows each item's report-by date and the first thing still to do", async () => {
    setup(true);
    await screen.findByTestId("suspect-parts");
    expect(screen.getByText("Notice and GIDEP report still to send")).toBeTruthy();
    expect(screen.getByText("2026-11-30")).toBeTruthy();
    expect(screen.getByText("1 need action.")).toBeTruthy();
  });

  it("lists the receipts and NCRs from the same PO or lot with what to look at", async () => {
    const first = response.items[0] as SuspectItem;
    const withRelated: SuspectResponse = {
      ...response,
      items: [
        {
          ...first,
          related: {
            receipts: [
              {
                id: "r1",
                receivedOn: "2026-10-01",
                poRef: "PO-1",
                item: "bar",
                quantity: 10,
                rejectedQty: 0,
                ncrRef: "",
                followUp: "accepted",
              },
            ],
            ncrs: [
              {
                id: "n1",
                ref: "NCR-004",
                foundOn: "2026-10-02",
                partNumber: "",
                open: true,
                via: "lot",
              },
            ],
            followUps: 2,
          },
        },
      ],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(withRelated), { status: 200 })),
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <SuspectPartsCard orgId="org_1" info={info(true)} onUpgrade={() => {}} />
      </QueryClientProvider>,
    );
    const box = await screen.findByTestId("suspect-related");
    expect(box.textContent).toContain(
      "Same PO or lot: 1 receipt on this PO (1 accepted in full); NCR-004 open",
    );
    expect(box.textContent).toContain("Accepted in full: check where these pieces went");
    expect(box.textContent).toContain("mentions this lot");
  });

  it("records an item with blank dates sent as null and the next number left to the server", async () => {
    const { posts } = setup(true);
    fireEvent.click(await screen.findByRole("button", { name: "Record a suspect item" }));
    fireEvent.change(screen.getByLabelText("Item"), { target: { value: "AN960 washers" } });
    fireEvent.change(screen.getByLabelText("Why suspect"), {
      target: { value: "Packaging re-marked" },
    });
    fireEvent.change(screen.getByLabelText(/^Quarantined where/), { target: { value: "Cage" } });
    fireEvent.click(screen.getByRole("button", { name: "Record item" }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({
      awareOn: "2026-11-26",
      item: "AN960 washers",
      why: "Packaging re-marked",
      quarantine: "Cage",
      notifiedOn: null,
      gidepOn: null,
      closedOn: null,
      disposition: null,
      authentic: "pending",
    });
    expect((posts[0] as { ref?: string }).ref).toBeUndefined();
  });

  it("says the plan when recording is not on it", async () => {
    setup(false);
    fireEvent.click(await screen.findByRole("button", { name: "Record a suspect item" }));
    expect(screen.getByText(/part of the Level 2 \+ Quality plan/)).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "Record item" }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("shows viewers the register without the form or Delete", async () => {
    setup(true, "viewer");
    await screen.findByTestId("suspect-parts");
    expect(screen.queryByRole("button", { name: "Record a suspect item" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
  });
});
