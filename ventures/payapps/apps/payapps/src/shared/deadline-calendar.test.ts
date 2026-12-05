import { describe, expect, it } from "vitest";
import { type CashReport, type CashReportProject, cashReport } from "./cash-report";
import {
  type DeadlineCalendarInputs,
  deadlineEvents,
  foldLine,
  icsCalendar,
  icsText,
} from "./deadline-calendar";
import type { LienDeadline } from "./lien-deadline";

const job = (over: Partial<CashReportProject>): CashReportProject =>
  ({
    id: "prj_1",
    name: "Riverside School",
    number: "2417",
    gcName: "Harbor Builders",
    outstanding: [],
    lienDeadline: null,
    ...over,
  }) as CashReportProject;

const report = (projects: CashReportProject[]): CashReport => ({
  ...cashReport([], "2026-11-29"),
  projects,
});

const empty: DeadlineCalendarInputs = {
  report: report([]),
  certificates: [],
  documents: [],
  rfis: [],
  submittals: [],
  punch: [],
  closeout: [],
};

const opts = {
  orgId: "org_1",
  appUrl: "https://payapps.example",
  uidDomain: "payapps.example",
  today: "2026-11-29",
};

const outstanding = (over: Record<string, unknown> = {}) =>
  ({
    payAppId: "pa_3",
    number: 3,
    applicationDate: "2026-11-25",
    periodTo: "2026-11-30",
    amountCents: 4_250_000,
    expectedCents: 4_500_000,
    receivedCents: 250_000,
    lastReceivedOn: null,
    status: "submitted",
    ageDays: 4,
    bucket: "0-30",
    dueOn: "2026-12-25",
    daysPastDue: 0,
    ownerPaidOn: null,
    awaitingOwner: false,
    dueByOuterLimit: false,
    ...over,
  }) as CashReportProject["outstanding"][number];

const lien = (over: Partial<LienDeadline> = {}): LienDeadline => ({
  state: "TX",
  label: "lien deadline",
  bondSuitDueOn: null,
  stateName: "Texas",
  citation: "Tex. Prop. Code § 53.052",
  act: "file your lien affidavit",
  statutoryOn: "2027-03-15",
  dueOn: "2027-03-15",
  rule: "the 15th day of the third month after the month your work ended",
  basis: "entered",
  fromOn: "2026-12-10",
  fromPayAppNumber: null,
  usedLastFurnishingAsCompletion: false,
  residentialRule: false,
  notes: [],
  ...over,
});

describe("deadlineEvents", () => {
  it("is empty with nothing dated", () => {
    expect(deadlineEvents(empty, opts)).toEqual([]);
  });

  it("puts each unpaid application on its due date, with the amount still owed", () => {
    const [e, ...rest] = deadlineEvents(
      { ...empty, report: report([job({ outstanding: [outstanding()] })]) },
      opts,
    );
    expect(rest).toEqual([]);
    expect(e).toMatchObject({
      uid: "payment-due-pa_3@payapps.example",
      kind: "payment_due",
      on: "2026-12-25",
      summary: "Payment due: Riverside School (#2417) #3, $42,500.00",
      url: "https://payapps.example/orgs/org_1/projects/prj_1/pay-apps/pa_3",
    });
    expect(e?.description).toContain("Still owed: $42,500.00 of $45,000.00.");
  });

  it("leaves out applications with no due date or waiting on the owner (pay-when-paid)", () => {
    const events = deadlineEvents(
      {
        ...empty,
        report: report([
          job({
            outstanding: [
              outstanding({ payAppId: "a", dueOn: null }),
              outstanding({ payAppId: "b", awaitingOwner: true }),
            ],
          }),
        ]),
      },
      opts,
    );
    expect(events).toEqual([]);
  });

  it("puts the lien deadline on the date to act by, with a two-week reminder", () => {
    const [e] = deadlineEvents(
      {
        ...empty,
        report: report([
          job({ lienDeadline: lien({ statutoryOn: "2027-03-14", dueOn: "2027-03-12" }) }),
        ]),
      },
      opts,
    );
    expect(e).toMatchObject({
      kind: "lien_deadline",
      on: "2027-03-12",
      summary: "Lien deadline: Riverside School (#2417)",
      alarmDays: 14,
    });
    expect(e?.description).toContain("The statute's date is 2027-03-14");
    expect(e?.description).toContain("Check the date with the statute or a lawyer");
  });

  it("says an estimated lien deadline was read from billing and asks for the real date", () => {
    const [e] = deadlineEvents(
      {
        ...empty,
        report: report([job({ lienDeadline: lien({ basis: "estimated", fromOn: "2026-11-01" }) })]),
      },
      opts,
    );
    expect(e?.description).toContain("Estimated from your billing (counted from 2026-11-01)");
    const [entered] = deadlineEvents(
      { ...empty, report: report([job({ lienDeadline: lien() })]) },
      opts,
    );
    expect(entered?.description).toContain("Counted from 2026-12-10.");
    expect(entered?.description).not.toContain("Estimated");
  });

  it("adds the Miller Act suit date when the notice is the date shown", () => {
    const events = deadlineEvents(
      {
        ...empty,
        report: report([
          job({
            lienDeadline: lien({
              state: "US",
              label: "Miller Act notice deadline",
              dueOn: "2027-01-08",
              bondSuitDueOn: "2027-10-11",
            }),
          }),
        ]),
      },
      opts,
    );
    expect(events.map((e) => [e.kind, e.on])).toEqual([
      ["lien_deadline", "2027-01-08"],
      ["bond_suit", "2027-10-11"],
    ]);
  });

  it("lists certificates and documents that expire, but not archived or undated ones", () => {
    const events = deadlineEvents(
      {
        ...empty,
        certificates: [
          {
            id: "ins_1",
            kind: "general_liability",
            label: null,
            carrier: "Acme Mutual",
            policyNumber: "GL-9",
            expiresOn: "2027-02-01",
            archived: false,
            holderGcs: ["Harbor Builders"],
          },
          {
            id: "ins_2",
            kind: "workers_comp",
            label: null,
            carrier: null,
            policyNumber: null,
            expiresOn: "2027-01-01",
            archived: true,
          },
        ],
        documents: [
          {
            id: "doc_1",
            kind: "contractor_license",
            label: null,
            issuer: null,
            jurisdiction: "NV",
            classification: null,
            number: "C2-1",
            effectiveOn: null,
            expiresOn: "2027-06-30",
            archived: false,
          },
          {
            id: "doc_2",
            kind: "other",
            label: "W-9",
            issuer: null,
            jurisdiction: null,
            classification: null,
            number: null,
            effectiveOn: null,
            expiresOn: null,
            archived: false,
          },
        ],
      } as DeadlineCalendarInputs,
      opts,
    );
    expect(events.map((e) => e.uid)).toEqual([
      "insurance-ins_1@payapps.example",
      "document-doc_1@payapps.example",
    ]);
    expect(events[0]?.description).toContain("Held by Harbor Builders.");
    // A renewal takes weeks, so expiry reminds a month ahead (both kinds).
    expect(events.map((e) => e.alarmDays)).toEqual([30, 30]);
  });

  it("lists open RFIs, submittals (newest revision only), punch and close-out items", () => {
    const base = {
      projectId: "prj_1",
      projectName: "Riverside",
      projectNumber: null,
      gcName: "Harbor",
    };
    const submittal = {
      ...base,
      specSection: "26 05 19",
      title: "Wire and cable",
      type: "product_data",
      submittedOn: "2026-11-20",
      requiredBy: "2026-12-04",
      returnedOn: null,
      action: null,
      neededOnSite: null,
      leadTimeDays: null,
      reviewDays: null,
    };
    const events = deadlineEvents(
      {
        ...empty,
        rfis: [
          {
            ...base,
            id: "rfi_1",
            number: 4,
            subject: "Panel location",
            sentOn: "2026-11-20",
            responseDueOn: "2026-12-01",
            answeredOn: null,
          },
          {
            ...base,
            id: "rfi_2",
            number: 5,
            subject: "Answered",
            sentOn: "2026-11-20",
            responseDueOn: "2026-12-01",
            answeredOn: "2026-11-25",
          },
        ],
        submittals: [
          { ...submittal, id: "sub_0", number: 7, revision: 0, requiredBy: "2026-11-25" },
          { ...submittal, id: "sub_1", number: 7, revision: 1 },
          {
            ...submittal,
            id: "sub_2",
            number: 8,
            revision: 0,
            submittedOn: null,
            requiredBy: null,
            neededOnSite: "2027-02-01",
            leadTimeDays: 42,
            reviewDays: 14,
          },
          // Returned approved: a required-by date on a closed submittal is no deadline.
          {
            ...submittal,
            id: "sub_3",
            number: 9,
            revision: 0,
            returnedOn: "2026-11-28",
            action: "approved",
          },
        ],
        punch: [
          {
            ...base,
            id: "pun_1",
            number: 2,
            description: "Cover plate",
            location: "Room 104",
            dueOn: "2026-12-03",
            completedOn: null,
            acceptedOn: null,
            disputeNote: null,
          },
          {
            ...base,
            id: "pun_2",
            number: 3,
            description: "Done",
            location: null,
            dueOn: "2026-12-03",
            completedOn: "2026-12-01",
            acceptedOn: null,
            disputeNote: null,
          },
        ],
        closeout: [
          {
            ...base,
            id: "clo_1",
            title: "As-builts",
            dueOn: "2026-12-15",
            sentOn: null,
            acceptedOn: null,
            waivedNote: null,
            requiredBy: null,
          },
          {
            ...base,
            id: "clo_sent",
            title: "Warranty letter",
            dueOn: "2026-12-15",
            sentOn: "2026-12-10",
            acceptedOn: null,
            waivedNote: null,
            requiredBy: null,
          },
          {
            ...base,
            id: "clo_2",
            title: "Waived",
            dueOn: "2026-12-15",
            sentOn: null,
            acceptedOn: null,
            waivedNote: "Not needed",
            requiredBy: null,
          },
        ],
      } as unknown as DeadlineCalendarInputs,
      opts,
    );
    expect(events.map((e) => [e.kind, e.on, e.uid.split("@")[0]])).toEqual([
      ["rfi_response_due", "2026-12-01", "rfi-rfi_1"],
      ["punch_due", "2026-12-03", "punch-pun_1"],
      ["submittal_back_due", "2026-12-04", "submittal-back-sub_1"],
      ["submittal_send_by", "2026-12-07", "submittal-send-sub_2"],
      ["closeout_due", "2026-12-15", "closeout-clo_1"],
    ]);
    expect(events[2]?.summary).toBe("Submittal 26 05 19-7 rev 1 due back: Riverside");
  });

  it("drops events more than 90 days past or two years ahead", () => {
    const events = deadlineEvents(
      {
        ...empty,
        report: report([
          job({
            outstanding: [
              outstanding({ payAppId: "old", dueOn: "2026-08-30" }),
              outstanding({ payAppId: "kept", dueOn: "2026-08-31" }),
              outstanding({ payAppId: "edge", dueOn: "2028-11-28" }), // today + 730
              outstanding({ payAppId: "far", dueOn: "2028-11-29" }), // today + 731
              outstanding({ payAppId: "impossible", dueOn: "2027-02-31" }), // not a calendar day
            ],
          }),
        ]),
      },
      opts,
    );
    expect(events.map((e) => e.uid)).toEqual([
      "payment-due-kept@payapps.example",
      "payment-due-edge@payapps.example",
    ]);
  });
});

describe("icsCalendar", () => {
  it("escapes TEXT values per RFC 5545", () => {
    expect(icsText("a\\b;c,d\ne\r\nf\u0007")).toBe("a\\\\b\\;c\\,d\\ne\\nf");
  });

  it("turns a lone CR (old Mac line end) into a line break, not a run-on word", () => {
    expect(icsText("first\rsecond")).toBe("first\\nsecond");
  });

  it("keeps a 75-octet first line whole and folds the rest at 74 after the space", () => {
    const line = `X:${"a".repeat(200)}`;
    const parts = foldLine(line).split("\r\n");
    expect(parts[0]).toHaveLength(75);
    expect(parts[1]).toHaveLength(75); // the leading space + 74 octets
    expect(parts.slice(1).every((p) => p.startsWith(" "))).toBe(true);
  });

  it("folds lines at 75 octets without splitting a character", () => {
    const long = `SUMMARY:${"é".repeat(60)}`;
    const folded = foldLine(long);
    const enc = new TextEncoder();
    for (const part of folded.split("\r\n"))
      expect(enc.encode(part).length).toBeLessThanOrEqual(75);
    expect(
      folded
        .split("\r\n")
        .map((p, i) => (i ? p.slice(1) : p))
        .join(""),
    ).toBe(long);
    expect(foldLine("SHORT:x")).toBe("SHORT:x");
    // 76 octets is one over the limit: folded, not passed through.
    expect(foldLine(`X:${"a".repeat(74)}`).split("\r\n")).toHaveLength(2);
  });

  it("writes all-day events with a stable uid, a URL and an alarm when asked", () => {
    const events = deadlineEvents(
      { ...empty, report: report([job({ outstanding: [outstanding()], lienDeadline: lien() })]) },
      opts,
    );
    const ics = icsCalendar(events, {
      name: "Test Electric, Inc. deadlines",
      stamp: new Date("2026-11-29T15:04:05Z"),
    });
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("X-WR-CALNAME:Test Electric\\, Inc. deadlines");
    expect(ics).toContain("DTSTAMP:20261129T150405Z");
    expect(ics).toContain("DTSTART;VALUE=DATE:20261225\r\nDTEND;VALUE=DATE:20261226");
    expect(ics).toContain("UID:payment-due-pa_3@payapps.example");
    expect(ics).toContain("TRIGGER:-P14D");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics.match(/END:VALARM/g)).toHaveLength(2);
    // No bare LF: every line ends CRLF.
    expect(ics.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
  });
});
