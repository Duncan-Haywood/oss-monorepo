// California's 540-ES dates in the estimated-tax calendar file (src/shared/estimate-ics.ts): which dates the
// feed lists (no September: California asks for nothing then) and what a 540-ES event says.
import { describe, expect, it } from "vitest";
import {
  type DueEvent,
  eventDescription,
  eventTitle,
  feedCaDueDates,
  renderEstimateCalendar,
} from "../../src/shared/estimate-ics";

const unfold = (ics: string) => ics.replace(/\r\n /g, "");

describe("feedCaDueDates", () => {
  it("on December 1, 2026 lists June 2026 to June 2027, with no September date", () => {
    const dates = feedCaDueDates("2026-12-01");
    expect(dates.map((d) => d.due)).toEqual([
      "2026-06-15",
      "2027-01-15",
      "2027-04-15",
      "2027-06-15",
    ]);
    expect(dates.find((d) => d.due === "2027-01-15")).toEqual({
      due: "2027-01-15",
      year: 2026,
      quarter: 3,
    });
    expect(dates.every((d) => d.quarter !== 2)).toBe(true);
  });
});

describe("a 540-ES event", () => {
  const ev: DueEvent = {
    due: "2027-01-15",
    year: 2026,
    quarter: 3,
    form: "540-ES",
    figures: { kind: "amount", stillToPay: 123_456, target: 300_000, credited: 176_544 },
  };

  it("names California and the amount in its title, and the federal title is unchanged", () => {
    expect(eventTitle(ev)).toBe("California estimated tax: $1,234.56 due");
    expect(eventTitle({ ...ev, figures: { kind: "covered", exempt: false, credited: 1 } })).toBe(
      "California estimated tax: covered so far",
    );
    expect(eventTitle({ ...ev, figures: null })).toBe("California estimated tax payment due");
    const { form: _f, ...federal } = ev;
    expect(eventTitle(federal)).toBe("Estimated tax: $1,234.56 due");
  });

  it("says it is Form 540-ES, the last installment, and carries California's disclaimer", () => {
    const d = eventDescription(ev, "2026-12-01", "https://app.example/o/x/estimated-tax");
    expect(d).toContain("The last 2026 California estimated payment (Form 540-ES) is due");
    expect(d).toContain("$3,000.00 to have paid by then, less $1,765.44 of 540-ES payments sent");
    expect(d).toContain("not tax advice");
    expect(d).not.toContain("1040-ES");
    const none = eventDescription(
      { ...ev, figures: { kind: "no-amount" } },
      "2026-12-01",
      "https://app.example/o/x/estimated-tax",
    );
    expect(none).toContain("not enough to project");
  });

  it("gets a UID of its own, so it never replaces the federal event for the same day", () => {
    const { form: _f, ...federal } = ev;
    const ics = unfold(
      renderEstimateCalendar({
        orgId: "org_1",
        orgName: "Shop",
        events: [federal, ev],
        now: new Date("2026-12-01T12:00:00Z"),
        pageUrl: "https://app.example/o/org_1/estimated-tax",
      }),
    );
    expect(ics).toContain("UID:estimated-tax-2026-q4-org_1@seller-books");
    expect(ics).toContain("UID:ca-estimated-tax-2026-q4-org_1@seller-books");
  });
});
