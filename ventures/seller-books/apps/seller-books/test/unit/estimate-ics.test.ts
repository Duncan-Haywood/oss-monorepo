// The estimated-tax calendar file (src/shared/estimate-ics.ts): which due dates it lists on a day, what each
// event says, and RFC 5545's line rules (CRLF, 75-octet lines, escaped text, unfolding back to the text).
import { describe, expect, it } from "vitest";
import {
  type DueEvent,
  eventTitle,
  feedDueDates,
  foldLine,
  isCalendarToken,
  renderEstimateCalendar,
} from "../../src/shared/estimate-ics";

const unfold = (ics: string) => ics.replace(/\r\n /g, "");
const field = (ics: string, name: string) =>
  unfold(ics)
    .split("\r\n")
    .filter((l) => l.startsWith(`${name}:`) || l.startsWith(`${name};`));
const unescapeText = (v: string) =>
  v.replace(/\\n/g, "\n").replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\\\/g, "\\");

describe("feedDueDates", () => {
  it("on December 1, 2026 lists the dates from June 2026 to September 2027", () => {
    const dates = feedDueDates("2026-12-01");
    expect(dates.map((d) => d.due)).toEqual([
      "2026-06-15",
      "2026-09-15",
      "2027-01-15",
      "2027-04-15",
      "2027-06-15",
      "2027-09-15",
    ]);
    // The January date belongs to the year before.
    expect(dates.find((d) => d.due === "2027-01-15")).toEqual({
      due: "2027-01-15",
      year: 2026,
      quarter: 3,
    });
    // 2028-01-15 is a Saturday and the 17th is King Day: the fourth 2027 payment moves to Tuesday the 18th.
    expect(feedDueDates("2027-02-01").at(-1)).toEqual({
      due: "2028-01-18",
      year: 2027,
      quarter: 3,
    });
  });

  it("always reaches the next four due dates, whatever the day", () => {
    for (let d = Date.UTC(2026, 0, 1); d < Date.UTC(2028, 0, 1); d += 86_400_000 * 3) {
      const today = new Date(d).toISOString().slice(0, 10);
      const upcoming = feedDueDates(today).filter((x) => x.due >= today);
      expect(upcoming.length, today).toBeGreaterThanOrEqual(4);
      const quarters = new Set(upcoming.slice(0, 4).map((x) => x.quarter));
      expect(quarters.size, today).toBe(4);
    }
  });
});

describe("eventTitle", () => {
  const base = { due: "2027-01-15", year: 2026, quarter: 3 };
  it("shows the amount, covered, or a plain title", () => {
    expect(
      eventTitle({
        ...base,
        figures: { kind: "amount", stillToPay: 123456, target: 200000, credited: 76544 },
      }),
    ).toBe("Estimated tax: $1,234.56 due");
    expect(eventTitle({ ...base, figures: { kind: "covered", exempt: false, credited: 5 } })).toBe(
      "Estimated tax: covered so far",
    );
    expect(eventTitle({ ...base, figures: { kind: "no-figures" } })).toBe(
      "Estimated tax payment due",
    );
    expect(eventTitle({ ...base, figures: null })).toBe("Estimated tax payment due");
  });
});

describe("renderEstimateCalendar", () => {
  const events: DueEvent[] = [
    { due: "2026-09-15", year: 2026, quarter: 2, figures: null },
    {
      due: "2027-01-15",
      year: 2026,
      quarter: 3,
      figures: { kind: "amount", stillToPay: 81250, target: 300000, credited: 218750 },
    },
    { due: "2027-04-15", year: 2027, quarter: 0, figures: { kind: "no-figures" } },
  ];
  const ics = renderEstimateCalendar({
    orgId: "org_abc",
    orgName: "Thrift, Flip; and \\Co",
    events,
    now: new Date("2026-12-01T14:05:09Z"),
    pageUrl: "https://example.test/o/org_abc/estimated-tax",
  });

  it("keeps RFC 5545's line rules", () => {
    expect(ics.endsWith("\r\n")).toBe(true);
    expect(ics.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
    for (const line of ics.split("\r\n")) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(field(ics, "X-WR-CALNAME")).toEqual([
      "X-WR-CALNAME:Estimated tax: Thrift\\, Flip\\; and \\\\Co",
    ]);
  });

  it("writes one all-day event per date, with a UID fixed by shop and date", () => {
    expect(field(ics, "UID")).toEqual([
      "UID:estimated-tax-2026-q3-org_abc@seller-books",
      "UID:estimated-tax-2026-q4-org_abc@seller-books",
      "UID:estimated-tax-2027-q1-org_abc@seller-books",
    ]);
    expect(field(ics, "DTSTART")).toEqual([
      "DTSTART;VALUE=DATE:20260915",
      "DTSTART;VALUE=DATE:20270115",
      "DTSTART;VALUE=DATE:20270415",
    ]);
    expect(field(ics, "DTEND")[1]).toBe("DTEND;VALUE=DATE:20270116");
    expect(field(ics, "DTSTAMP")[0]).toBe("DTSTAMP:20261201T140509Z");
  });

  it("puts the amount in the title and the working in the description", () => {
    expect(field(ics, "SUMMARY")).toEqual([
      "SUMMARY:Estimated tax payment due",
      "SUMMARY:Estimated tax: $812.50 due",
      "SUMMARY:Estimated tax payment due",
    ]);
    const descs = field(ics, "DESCRIPTION")
      .filter((l) => !l.includes("in 7 days"))
      .map((l) => unescapeText(l.slice("DESCRIPTION:".length)));
    expect(descs[0]).toContain("This date has passed.");
    expect(descs[1]).toContain(
      "The fourth 2026 estimated payment (Form 1040-ES) is due January 15, 2027.",
    );
    expect(descs[1]).toContain(
      "on December 1, 2026: about $812.50 still to pay by this date ($3,000.00 to have paid by then, less $2,187.50 paid or withheld)",
    );
    expect(descs[1]).toContain("Estimated tax page: https://example.test/o/org_abc/estimated-tax");
    expect(descs[1]).toContain("not tax advice");
    expect(descs[2]).toContain("No figures are saved for 2027");
  });

  it("gives upcoming dates a reminder a week before, past dates none", () => {
    const blocks = unfold(ics).split("BEGIN:VEVENT").slice(1);
    expect(blocks.map((b) => b.includes("TRIGGER:-P7D"))).toEqual([false, true, true]);
  });
});

describe("foldLine", () => {
  it("splits on characters, never inside a multi-byte one", () => {
    const line = `DESCRIPTION:${"é".repeat(60)}`;
    const folded = foldLine(line);
    for (const l of folded.split("\r\n"))
      expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
    expect(folded.replace(/\r\n /g, "")).toBe(line);
  });
});

describe("isCalendarToken", () => {
  it("takes the prefix and 43 base64url characters only", () => {
    expect(isCalendarToken(`sbcal_${"A".repeat(43)}`)).toBe(true);
    expect(isCalendarToken(`sbcal_${"A".repeat(42)}`)).toBe(false);
    expect(isCalendarToken(`sbcal_${"A".repeat(42)}/`)).toBe(false);
    expect(isCalendarToken(`cal_${"A".repeat(43)}`)).toBe(false);
  });
});
