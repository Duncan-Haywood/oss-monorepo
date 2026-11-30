// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SampleBanner, SampleOffer } from "./Sample";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const wrap = (ui: ReactNode) =>
  render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

function stubFetch(body: unknown, status = 200) {
  const fetch = vi.fn(
    async (_path: string, _init?: RequestInit) => new Response(JSON.stringify(body), { status }),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

describe("SampleOffer", () => {
  it("opens the sample and hands back its id", async () => {
    const fetch = stubFetch({ orgId: "org_sample" }, 201);
    const onOpened = vi.fn();
    wrap(<SampleOffer onOpened={onOpened} />);
    fireEvent.click(screen.getByRole("button", { name: "Open the sample shop" }));
    await waitFor(() => expect(onOpened).toHaveBeenCalledWith("org_sample"));
    expect(fetch.mock.calls[0]?.[0]).toBe("/api/me/sample-workspace");
  });
});

describe("SampleBanner", () => {
  it("says it is made up and offers the way to a real organization", () => {
    const onCreate = vi.fn();
    wrap(<SampleBanner orgId="org_s" isOwner={false} onCreate={onCreate} onRemoved={vi.fn()} />);
    expect(screen.getByRole("note").textContent).toMatch(/made-up/);
    expect(screen.queryByRole("button", { name: "Remove the sample" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Create your own organization" }));
    expect(onCreate).toHaveBeenCalled();
  });

  it("removes the sample for its owner after confirming", async () => {
    const fetch = stubFetch({ ok: true });
    vi.stubGlobal("confirm", () => true);
    const onRemoved = vi.fn();
    wrap(<SampleBanner orgId="org_s" isOwner onCreate={vi.fn()} onRemoved={onRemoved} />);
    fireEvent.click(screen.getByRole("button", { name: "Remove the sample" }));
    await waitFor(() => expect(onRemoved).toHaveBeenCalled());
    expect(fetch.mock.calls[0]?.[0]).toBe("/api/orgs/org_s");
    expect(fetch.mock.calls[0]?.[1]?.method).toBe("DELETE");
  });
});
