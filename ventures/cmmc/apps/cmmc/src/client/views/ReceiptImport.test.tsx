// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { workbook } from "../../../test/unit/xlsx-writer";
import { ReceiptImport, type ReceiptImportPreview } from "./ReceiptImport";

const preview = (over: Partial<ReceiptImportPreview> = {}): ReceiptImportPreview => ({
  columns: {
    receivedOn: "Date Rec'd",
    supplier: "Vendor",
    poRef: "PO",
    item: null,
    description: null,
    dueOn: "Due",
    quantity: "Qty",
    accepted: null,
    rejectedQty: "Rejected",
    result: null,
    ncrRef: null,
    notes: null,
  },
  dates: { order: "mdy", source: "default", numeric: 0 },
  changes: [
    {
      line: 2,
      supplierId: "sup_1",
      supplierName: "Acme Anodizing",
      poRef: "PO 1042",
      item: "",
      dueOn: "2026-11-20",
      receivedOn: "2026-11-23",
      daysLate: 3,
      quantity: 40,
      rejectedQty: 2,
      rejectedFrom: "file",
      ncrRef: "",
    },
  ],
  alreadyListed: 1,
  unknownSuppliers: [{ name: "Steel Depot", rows: 2 }],
  issues: [{ line: null, message: '"Steel Depot" is not on the Suppliers tab.' }],
  existing: 1,
  max: 20000,
  applied: false,
  ...over,
});

function setup(opts: { file?: File; canAdd?: boolean } = {}) {
  const calls: { apply: boolean; csv: string }[] = [];
  const imported = vi.fn();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe("/api/orgs/org_1/supplier-receipts/import");
      const body = JSON.parse(String(init.body));
      calls.push(body);
      return new Response(JSON.stringify({ ...preview(), applied: body.apply }), {
        headers: { "Content-Type": "application/json" },
      });
    }),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ReceiptImport
        orgId="org_1"
        today="2026-11-28"
        canAdd={opts.canAdd ?? true}
        onImported={imported}
        onClose={() => {}}
      />
    </QueryClientProvider>,
  );
  const chosen =
    opts.file ??
    new File(["Received,Supplier,Qty\n2026-11-23,Acme Anodizing,40\n"], "log.csv", {
      type: "text/csv",
    });
  fireEvent.change(screen.getByLabelText("Receiving log file"), { target: { files: [chosen] } });
  return { calls, imported };
}

afterEach(() => vi.unstubAllGlobals());

describe("ReceiptImport", () => {
  it("previews the deliveries and the suppliers left out, then imports", async () => {
    const { calls, imported } = setup();
    const button = screen.getByRole("button", { name: "Preview" });
    await vi.waitFor(() => expect(button).not.toBeDisabled());
    fireEvent.click(button);
    expect(await screen.findByText(/1 delivery, 1 late, 1 already in the log/)).toBeVisible();
    expect(screen.getByText("3 d late")).toBeVisible();
    expect(
      screen.getByText(/Not on the Suppliers tab, so left out: Steel Depot \(2\)/),
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Import (1 delivery, 1 late)" }));
    expect(await screen.findByRole("status")).toHaveTextContent("1 delivery, 1 late");
    expect(calls.map((c) => c.apply)).toEqual([false, true]);
    expect(imported).toHaveBeenCalledTimes(1);
  });

  it("offers no import below the quality plan", async () => {
    setup({ canAdd: false });
    const button = screen.getByRole("button", { name: "Preview" });
    await vi.waitFor(() => expect(button).not.toBeDisabled());
    fireEvent.click(button);
    expect(await screen.findByText(/needs the Level 2 \+ Quality plan/)).toBeVisible();
    expect(screen.queryByRole("button", { name: /^Import \(/ })).toBeNull();
  });

  it("reads an .xlsx in the browser and picks the sheet with deliveries", async () => {
    const wb = await workbook({
      Notes: { 1: ["Receiving log, kept at the dock"] },
      Log: {
        1: ["Received", "Supplier", "Qty"],
        2: ["2026-11-02", "Acme", "5"],
        3: ["2026-11-03", "Acme", "6"],
      },
    });
    const { calls } = setup({ file: new File([wb as BlobPart], "log.xlsx") });
    const sheet = await screen.findByRole("combobox", { name: "Sheet" });
    expect(sheet).toHaveDisplayValue("Log (2 deliveries)");
    const button = screen.getByRole("button", { name: "Preview" });
    await vi.waitFor(() => expect(button).not.toBeDisabled());
    fireEvent.click(button);
    expect(await screen.findByText(/log\.xlsx \(Log\)/)).toBeVisible();
    expect(calls[0]?.csv).toBe("Received,Supplier,Qty\r\n2026-11-02,Acme,5\r\n2026-11-03,Acme,6");
  });
});
