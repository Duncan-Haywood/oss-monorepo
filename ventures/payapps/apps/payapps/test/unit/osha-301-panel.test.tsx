// @vitest-environment happy-dom
// The OSHA 301 panel: shows the case's fields 1, 10 and 11, what is blank, the PII warning; asks the
// facility only when treatment was away from the worksite and the date of death only for a death;
// saves the whole report with blanks as null; links both PDF copies once saved.
import type { Osha301Dto } from "@shared/api/types";
import { blankOsha301 } from "@shared/osha-301";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Osha301Panel, osha301Body } from "../../src/client/components/osha-301-panel";

afterEach(() => vi.unstubAllGlobals());

const base = "/api/orgs/org_1/osha-log";
const dto = (over: Partial<Osha301Dto> = {}): Osha301Dto => ({
  caseId: "osha_1",
  caseNumber: "3",
  employeeName: "Lee Park",
  occurredOn: "2026-05-02",
  outcome: "days_away",
  privacyReason: null,
  logDescription: "Strained lower back lifting a conduit bundle",
  fields: blankOsha301(),
  saved: false,
  updatedAt: null,
  missing: ["3) Date of birth"],
  warnings: [],
  ...over,
});

function mount(first: Osha301Dto, saved = first) {
  const puts: unknown[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === "PUT") {
        puts.push(JSON.parse(init.body as string));
        return new Response(JSON.stringify(saved), { status: 200 });
      }
      return new Response(JSON.stringify(first), { status: 200 });
    }),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Osha301Panel base={base} caseId="osha_1" onClose={() => {}} />
    </QueryClientProvider>,
  );
  return puts;
}

describe("Osha301Panel", () => {
  it("fills from the case, saves the whole report, then links both copies", async () => {
    const puts = mount(
      dto(),
      dto({ saved: true, updatedAt: "2026-05-04T10:00:00.000Z", missing: [] }),
    );
    expect(await screen.findByText(/Incident report \(OSHA 301\), case 3: Lee Park/)).toBeTruthy();
    expect(screen.getByText(/Still blank: 3\) Date of birth/)).toBeTruthy();
    expect(screen.getByText(/10\) Case number from the Log/).parentElement?.textContent).toMatch(
      /Case number from the Log: 3.*Date of injury or illness: 2026-05-02/,
    );
    expect(screen.queryByText("Not saved yet.")).toBeTruthy();
    // No facility fields until treatment away from the worksite is checked; no date of death.
    expect(screen.queryByLabelText("Facility")).toBeNull();
    expect(screen.queryByLabelText(/Date of death/)).toBeNull();
    fireEvent.click(screen.getAllByLabelText("Yes")[0] as HTMLElement);
    fireEvent.change(screen.getByLabelText("Facility"), {
      target: { value: "Springfield Urgent Care" },
    });
    fireEvent.change(
      screen.getByLabelText("16) What was the injury or illness?", { exact: false }),
      {
        target: { value: "Strained lower back" },
      },
    );
    fireEvent.click(screen.getByText("Save the 301"));
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]).toMatchObject({
      treatedAwayFromWorksite: true,
      facilityName: "Springfield Urgent Care",
      injuryOrIllness: "Strained lower back",
      physicianName: null,
      timeCannotBeDetermined: false,
    });
    const full = await screen.findByText("Download the 301 (PDF)");
    expect(full.getAttribute("href")).toBe(`${base}/cases/osha_1/incident-report.pdf`);
    expect(screen.getByText(/Case section only/).getAttribute("href")).toBe(
      `${base}/cases/osha_1/incident-report.pdf?copy=representative`,
    );
  });

  it("asks the date of death for a death and shows PII warnings", async () => {
    mount(
      dto({
        outcome: "death",
        warnings: [
          "Field 15 has the employee's name; OSHA asks for no names, phone numbers or Social Security numbers in fields 14 to 17.",
        ],
      }),
    );
    expect(await screen.findByLabelText(/18\) If the employee died/)).toBeTruthy();
    expect(screen.getByText(/Field 15 has the employee's name/)).toBeTruthy();
  });
});

describe("osha301Body", () => {
  it("sends blank text as null and keeps the rest", () => {
    const b = osha301Body({ ...blankOsha301(), employeeCity: "  ", employeeZip: "62701" });
    expect(b.employeeCity).toBeNull();
    expect(b.employeeZip).toBe("62701");
    expect(b.timeCannotBeDetermined).toBe(false);
  });
});
