// @vitest-environment happy-dom
// Merging two spellings of one sub or supplier on the Subs and suppliers page
// (src/client/pages/vendors.tsx).
import type { VendorMergeResultDto } from "@shared/api/types";
import { vendorGroups } from "@shared/vendor-spellings";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MergeForm, mergedText, usesText } from "../../src/client/pages/vendors";

afterEach(() => vi.unstubAllGlobals());

const group = vendorGroups([
  {
    name: "ABC Supply",
    commitments: 2,
    costs: 0,
    certificates: 0,
    committedCents: 100,
    latest: "2026-10-01",
  },
  {
    name: "abc supply, inc.",
    commitments: 1,
    costs: 1,
    certificates: 0,
    committedCents: 50,
    latest: "2026-10-20",
  },
])[0];

it("says where a name is saved", () => {
  expect(usesText({ commitments: 1, costs: 3, certificates: 1 })).toBe(
    "1 order or subcontract · 3 costs · 1 certificate",
  );
  expect(usesText({ commitments: 0, costs: 0, certificates: 0 })).toBe("not used");
  expect(usesText({ commitments: 0, costs: 0, certificates: 0, bidLines: 2 })).toBe(
    "2 lines on open bids",
  );
  const r: VendorMergeResultDto = {
    into: "ABC Supply",
    merged: ["abc supply, inc."],
    commitments: 1,
    costs: 1,
    certificates: 0,
    bidLines: 1,
  };
  expect(mergedText(r)).toBe(
    "Merged “abc supply, inc.” into “ABC Supply”: 3 saved rows renamed (1 order or subcontract · 1 cost · 1 line on an open bid).",
  );
});

it("offers the preferred spelling, and merges the others into the one picked", async () => {
  if (!group) throw new Error("fixture");
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return Response.json({
        into: "abc supply, inc.",
        merged: ["ABC Supply"],
        commitments: 2,
        costs: 0,
        certificates: 0,
        bidLines: 0,
      });
    }),
  );
  const onDone = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MergeForm orgId="org_1" group={group} onDone={onDone} />
    </QueryClientProvider>,
  );
  expect(screen.getByRole("button", { name: "Merge into “ABC Supply”" })).toBeTruthy();
  fireEvent.click(screen.getByLabelText(/abc supply, inc\./));
  fireEvent.click(screen.getByRole("button", { name: "Merge into “abc supply, inc.”" }));
  await waitFor(() => expect(onDone).toHaveBeenCalled());
  expect(calls).toHaveLength(1);
  expect(calls[0]?.url).toBe("/api/orgs/org_1/vendors/merge");
  expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({
    into: "abc supply, inc.",
    from: ["ABC Supply"],
  });
});
