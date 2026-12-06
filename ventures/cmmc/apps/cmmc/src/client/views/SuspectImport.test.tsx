// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { workbook } from "../../../test/unit/xlsx-writer";
import { SuspectImport, type SuspectImportPreview } from "./SuspectImport";

const preview = (): SuspectImportPreview => ({
  columns: {
    ref: "Report no.",
    awareOn: "Date aware",
    item: "Item",
    supplier: null,
    poRef: null,
    lot: null,
    quantity: null,
    electronic: null,
    howFound: "How found",
    why: "Why suspect",
    quarantine: "Quarantined where",
    notifiedOn: null,
    gidepOn: null,
    noGidepReason: null,
    instructions: null,
    authentic: null,
    disposition: null,
    closedOn: null,
    notes: null,
  },
  dates: { order: "mdy", source: "default", numeric: 0 },
  changes: [
    {
      line: 2,
      ref: "CF-007",
      refFrom: "file",
      awareOn: "2026-11-25",
      item: "17-4 PH bar",
      howFound: "receiving",
      howFoundFrom: "file",
      disposition: null,
      reportBy: "2027-01-24",
      check: "due",
    },
    {
      line: 3,
      ref: "CF-008",
      refFrom: "numbered",
      awareOn: "2026-09-01",
      item: "IC 74HC00",
      howFound: "other",
      howFoundFrom: "default",
      disposition: null,
      reportBy: "2026-10-31",
      check: "noticeLate",
    },
  ],
  alreadyListed: 1,
  issues: [{ line: 4, message: "This row: no item, so the row is left out." }],
  existing: 1,
  max: 2000,
  applied: false,
});

function setup(opts: { file?: File; canAdd?: boolean } = {}) {
  const calls: { apply: boolean; csv: string }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe("/api/orgs/org_1/suspect-parts/import");
      const body = JSON.parse(String(init.body));
      calls.push(body);
      return new Response(JSON.stringify({ ...preview(), applied: body.apply }), {
        headers: { "Content-Type": "application/json" },
      });
    }),
  );
  const onImported = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SuspectImport
        orgId="org_1"
        today="2026-12-05"
        canAdd={opts.canAdd ?? true}
        onUpgrade={() => {}}
        onImported={onImported}
        onClose={() => {}}
      />
    </QueryClientProvider>,
  );
  const chosen =
    opts.file ??
    new File(["Date aware,Item,Why suspect\n2026-11-25,bar,heat\n"], "register.csv", {
      type: "text/csv",
    });
  fireEvent.change(screen.getByLabelText("Suspect parts register file"), {
    target: { files: [chosen] },
  });
  return { calls, onImported };
}

afterEach(() => vi.unstubAllGlobals());

describe("SuspectImport", () => {
  it("previews with each item's report-by date and check, then applies", async () => {
    const { calls, onImported } = setup();
    const button = screen.getByRole("button", { name: "Preview" });
    await vi.waitFor(() => expect(button).not.toBeDisabled());
    fireEvent.click(button);
    expect(
      await screen.findByText(/2 items, 2 needing action, 1 already in the register/),
    ).toBeVisible();
    expect(screen.getByText("Notice past the 60 days")).toBeVisible();
    expect(screen.getByText("(numbered)")).toBeVisible();
    expect(screen.getByText("(not given)")).toBeVisible();
    expect(screen.getByText(/Line 4:/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Import (2 items, 2 needing action)" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Imported from register.csv");
    expect(calls.map((c) => c.apply)).toEqual([false, true]);
    expect(onImported).toHaveBeenCalledOnce();
  });

  it("shows the preview below the quality plan, with no import button", async () => {
    setup({ canAdd: false });
    const button = screen.getByRole("button", { name: "Preview" });
    await vi.waitFor(() => expect(button).not.toBeDisabled());
    fireEvent.click(button);
    expect(await screen.findByRole("note")).toHaveTextContent("needs the Level 2 + Quality plan");
    expect(screen.queryByRole("button", { name: /^Import \(/ })).toBeNull();
  });

  it("picks the template's Suspect items sheet from the workbook and sends only it", async () => {
    const wb = await workbook({
      "How to use": { 1: ["Counterfeit parts register"] },
      "Suspect items": {
        1: ["Report no.", "Date aware", "Item", "Why suspect", "Report by", "Check"],
        2: ["CF-001", "2026-11-20", "17-4 PH bar", "Heat number does not match", "", ""],
      },
      Sources: { 1: ["Supplier", "What they supply"], 2: ["Acme Metals", "bar"] },
    });
    const { calls } = setup({ file: new File([wb as BlobPart], "counterfeit-register.xlsx") });
    expect(await screen.findByRole("combobox", { name: "Sheet" })).toHaveDisplayValue(
      "Suspect items (1 item)",
    );
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.csv).toContain("CF-001");
    expect(calls[0]?.csv).not.toContain("Acme Metals");
  });
});
