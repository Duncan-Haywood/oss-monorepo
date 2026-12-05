// @vitest-environment happy-dom

import type { OshaYearDto } from "@shared/api/types";
import { ITA_300A_COLUMNS } from "@shared/osha-ita";
import { summarise } from "@shared/osha-log";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { OshaItaUpload } from "../../src/client/components/osha-ita-upload";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const settings: OshaYearDto = {
  year: 2026,
  establishmentName: "Test Mechanical",
  establishmentAddress: "12 Shop Rd, Springfield, IL 62704",
  establishmentStreet: "12 Shop Rd",
  establishmentCity: "Springfield",
  establishmentState: "IL",
  establishmentZip: "62704",
  naics: "238220",
  peakEmployees: 31,
  averageEmployees: 24,
  hoursWorked: 49_920,
  certifiedBy: null,
  certifiedTitle: null,
  certifiedOn: null,
};

it("asks for the EIN, builds the file in the browser and sends nothing to PayApps", async () => {
  const fetchSpy = vi.spyOn(globalThis, "fetch");
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  const blobs: Blob[] = [];
  const createUrl = vi.fn((b: Blob) => {
    blobs.push(b);
    return "blob:x";
  });
  Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: vi.fn() });
  render(
    <OshaItaUpload
      settings={settings}
      summary={summarise(2026, [])}
      companyName="Test Mechanical LLC"
      mustFile={true}
      submitBy="2027-03-02"
    />,
  );
  expect(screen.getByText(/by 2027-03-02/)).toBeTruthy();
  const button = screen.getByRole("button", { name: /Download the 2026 300A upload file/ });
  expect((button as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByText(/Enter the company's EIN/)).toBeTruthy();

  fireEvent.change(screen.getByLabelText(/Company EIN \(not saved\)/), {
    target: { value: "12-3456789" },
  });
  expect((button as HTMLButtonElement).disabled).toBe(false);
  fireEvent.click(button);
  expect(createUrl).toHaveBeenCalledTimes(1);
  const csv = await (blobs[0] as Blob).text();
  const [header, row] = csv.split("\r\n");
  expect(header).toBe(ITA_300A_COLUMNS.join(","));
  expect(row).toBe(
    "Test Mechanical,123456789,Test Mechanical LLC,12 Shop Rd,Springfield,IL,62704,238220,,21,,2026,24,49920,2,0,0,0,0,0,0,0,0,0,0,0,0,",
  );
  expect(fetchSpy).not.toHaveBeenCalled();
});

it("lists what blocks the file and keeps the button off", () => {
  render(
    <OshaItaUpload
      settings={{ ...settings, establishmentStreet: "PO Box 4", naics: "2382" }}
      summary={summarise(2026, [])}
      companyName="Test Mechanical LLC"
      mustFile={null}
      submitBy="2027-03-02"
    />,
  );
  fireEvent.change(screen.getByLabelText(/Company EIN/), { target: { value: "123456789" } });
  expect(screen.getByText(/not a PO box/)).toBeTruthy();
  expect(screen.getByText(/six-digit NAICS code/)).toBeTruthy();
  expect((screen.getByRole("button", { name: /Download/ }) as HTMLButtonElement).disabled).toBe(
    true,
  );
});
