// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ShipmentsImport, type ShipmentsPreview } from "./ShipmentsImport";

const preview: ShipmentsPreview = {
  columns: {
    promisedOn: "Promised Date",
    shippedOn: "Ship Date",
    ref: "Sales Order",
    lineNo: null,
    customer: "Customer",
  },
  dates: { order: "mdy", source: "default", numeric: 4 },
  counted: 4,
  linesRead: 4,
  notShipped: 1,
  customers: [
    { name: "Acme Aero", key: "acme aero", lines: 3 },
    { name: "Blue Ridge", key: "blue ridge", lines: 1 },
  ],
  customer: "",
  months: [
    {
      month: "2026-09",
      shipped: 2,
      onTime: 1,
      value: 50,
      note: "late: SO-2",
      met: false,
      replaces: 80,
    },
    { month: "2026-10", shipped: 2, onTime: 2, value: 100, note: "", met: true, replaces: null },
  ],
  issues: [{ line: 5, message: "SO-9: shipped with no promised date" }],
  applied: false,
};

function setup(canAdd = true) {
  const calls: Record<string, unknown>[] = [];
  const onImported = vi.fn();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      calls.push(body);
      return new Response(JSON.stringify({ ...preview, applied: body.apply }), {
        headers: { "Content-Type": "application/json" },
      });
    }),
  );
  vi.stubGlobal("confirm", () => true);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ShipmentsImport
        orgId="org_1"
        objectiveId="qob_1"
        unit="%"
        today="2026-11-28"
        canAdd={canAdd}
        onImported={onImported}
        onClose={() => {}}
      />
    </QueryClientProvider>,
  );
  const file = new File(
    ["Sales Order,Promised Date,Ship Date\nSO-1,10/01/2026,10/01/2026\n"],
    "ships.csv",
    {
      type: "text/csv",
    },
  );
  fireEvent.change(screen.getByLabelText("Shipments file"), { target: { files: [file] } });
  return { calls, onImported };
}

afterEach(() => vi.unstubAllGlobals());

describe("ShipmentsImport", () => {
  it("previews each month and the result it replaces, then records them", async () => {
    const { calls, onImported } = setup();
    await waitFor(() =>
      expect((screen.getByText("Preview") as HTMLButtonElement).disabled).toBe(false),
    );
    fireEvent.click(screen.getByText("Preview"));
    expect(await screen.findByText("1 of 2")).toBeTruthy();
    expect(screen.getByText("80%")).toBeTruthy();
    expect(screen.getByText(/1 not shipped yet, left out/)).toBeTruthy();
    expect(screen.getByText(/SO-9: shipped with no promised date/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Customer"), { target: { value: "acme aero" } });
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]).toMatchObject({ apply: false, customer: "acme aero", graceDays: 0 });
    fireEvent.click(await screen.findByText(/Record \(2 months, replacing 1 typed in\)/));
    await waitFor(() => expect(onImported).toHaveBeenCalled());
    expect(calls[2]).toMatchObject({ apply: true, customer: "acme aero" });
  });

  it("previews without the record button off the quality plan", async () => {
    setup(false);
    await waitFor(() =>
      expect((screen.getByText("Preview") as HTMLButtonElement).disabled).toBe(false),
    );
    fireEvent.click(screen.getByText("Preview"));
    expect(await screen.findByText(/needs the Level 2 \+ Quality plan/)).toBeTruthy();
    expect(screen.queryByText(/^Record \(/)).toBeNull();
  });
});
