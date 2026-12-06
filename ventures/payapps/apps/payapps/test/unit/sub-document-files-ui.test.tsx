// @vitest-environment happy-dom
// The files kept with a sub's W-9 or license record: a W-9 asks before keeping the signed form (it
// shows the sub's TIN) and then sends the consent with the upload; any other kind goes straight to
// the files; a viewer is never asked.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { SubDocumentFiles } from "../../src/client/components/sub-documents";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function routed() {
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return Response.json({
        items: [],
        storage: { usedBytes: 0, limitBytes: 1_000_000 },
        enabled: true,
      });
    }),
  );
  return calls;
}

function mountUi(ui: ReactNode) {
  const rootRoute = createRootRoute({
    component: () => <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>,
  });
  const router = createRouter({ routeTree: rootRoute, history: createMemoryHistory() });
  render(<RouterProvider router={router as never} />);
}

it("asks before keeping a sub's signed W-9, then opens the files for that record", async () => {
  const calls = routed();
  mountUi(
    <SubDocumentFiles
      orgId="org_1"
      doc={{ id: "sdoc_w9", kind: "w9", vendor: "Ace Drywall, Inc.", files: [] }}
      canEdit
    />,
  );
  expect(
    await screen.findByText(/Ace Drywall, Inc\.'s taxpayer identification number/),
  ).toBeTruthy();
  expect(calls.some((c) => c.url.endsWith("/attachments"))).toBe(false);
  fireEvent.click(screen.getByRole("checkbox", { name: /Keep the signed W-9/ }));
  expect(await screen.findByText(/Keep the paper itself with its record/)).toBeTruthy();
  await waitFor(() =>
    expect(calls.some((c) => c.url === "/api/orgs/org_1/sub-documents/sdoc_w9/attachments")).toBe(
      true,
    ),
  );
});

it("goes straight to the files for a license, and never asks a viewer", async () => {
  routed();
  mountUi(
    <SubDocumentFiles
      orgId="org_1"
      doc={{ id: "sdoc_lic", kind: "contractor_license", vendor: "Ace", files: [] }}
      canEdit
    />,
  );
  expect(await screen.findByText(/Keep the paper itself with its record/)).toBeTruthy();
  expect(screen.queryByRole("checkbox", { name: /Keep the signed W-9/ })).toBeNull();
  cleanup();
  mountUi(
    <SubDocumentFiles
      orgId="org_1"
      doc={{ id: "sdoc_w9", kind: "w9", vendor: "Ace", files: [] }}
      canEdit={false}
    />,
  );
  expect(await screen.findByText(/Keep the paper itself with its record/)).toBeTruthy();
  expect(screen.queryByRole("checkbox")).toBeNull();
});
