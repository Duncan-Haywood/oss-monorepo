// @vitest-environment happy-dom
// "Supplier or sub for these lines" on the estimate's spreadsheet import: the typed name lands on
// the material lines added to the editor (and from there, on the purchase orders when the bid is
// won); the price list's import has no such box.
import type { ImportedEstimateLine } from "@shared/estimate-import";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { EstimateImport } from "../../src/client/components/estimate-import";

const PASTE = "Description\tQty\tUnit\tUnit cost\n2x4 8 ft\t146\tpcs\t4.10\nTyvek\t3\tRL\t189.50";

it("puts the typed supplier on each imported material line and shows it in the preview", () => {
  const onAdd = vi.fn<(l: ImportedEstimateLine[]) => void>();
  render(<EstimateImport existingLines={0} defaultBidItem="Framing" onAdd={onAdd} />);
  fireEvent.click(screen.getByText("Import from a spreadsheet"));
  fireEvent.change(screen.getByPlaceholderText("e.g. ABC Supply"), {
    target: { value: "City Lumber" },
  });
  fireEvent.change(screen.getByLabelText("Pasted rows"), { target: { value: PASTE } });
  fireEvent.click(screen.getByText("Read pasted rows"));
  expect(screen.getByText("Supplier or sub")).toBeTruthy();
  expect(screen.getAllByText("City Lumber")).toHaveLength(2);
  fireEvent.click(screen.getByText("Add 2 lines to the estimate"));
  expect(onAdd.mock.calls[0]?.[0].map((l) => [l.description, l.vendor])).toEqual([
    ["2x4 8 ft", "City Lumber"],
    ["Tyvek", "City Lumber"],
  ]);
});

it("has no supplier box on the price list's import", () => {
  render(
    <EstimateImport
      target="price-list"
      existingLines={0}
      defaultBidItem="Price list"
      onAdd={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByText("Import from a spreadsheet"));
  expect(screen.queryByPlaceholderText("e.g. ABC Supply")).toBeNull();
});
