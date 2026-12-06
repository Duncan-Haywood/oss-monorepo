import { describe, expect, it } from "vitest";
import {
  dueSuspectReminders,
  missingReports,
  OVERDUE_STAGE,
  oldestAwareInStage,
  type SuspectReminderRow,
  suspectReminderStage,
  suspectReportDates,
} from "./suspect-reminders";

const row = (over: Partial<SuspectReminderRow> = {}): SuspectReminderRow => ({
  id: "s1",
  ref: "CF-001",
  awareOn: "2026-11-01", // report by 2026-12-31
  item: "bar",
  supplier: "",
  notifiedOn: null,
  gidepOn: null,
  noGidepReason: "",
  authentic: "pending",
  closedOn: null,
  ...over,
});

describe("suspectReminderStage", () => {
  it("is 14 within two weeks, 3 within three days, 0 for 30 days after, else null", () => {
    expect(suspectReminderStage(15)).toBeNull();
    expect(suspectReminderStage(14)).toBe(14);
    expect(suspectReminderStage(4)).toBe(14);
    expect(suspectReminderStage(3)).toBe(3);
    expect(suspectReminderStage(0)).toBe(3);
    expect(suspectReminderStage(-1)).toBe(OVERDUE_STAGE);
    expect(suspectReminderStage(-30)).toBe(OVERDUE_STAGE);
    expect(suspectReminderStage(-31)).toBeNull();
    expect(suspectReminderStage(Number.NaN)).toBeNull();
  });
});

describe("missingReports", () => {
  it("lists the notice and the GIDEP report until each is dated or excused", () => {
    expect(missingReports(row())).toEqual(["notice", "gidep"]);
    expect(missingReports(row({ notifiedOn: "2026-11-02" }))).toEqual(["gidep"]);
    expect(missingReports(row({ gidepOn: "2026-11-02" }))).toEqual(["notice"]);
    expect(missingReports(row({ noGidepReason: "  " }))).toEqual(["notice", "gidep"]);
    expect(
      missingReports(row({ notifiedOn: "2026-11-02", noGidepReason: "Prime reports" })),
    ).toEqual([]);
  });

  it("is empty for a closed row or one shown authentic", () => {
    expect(missingReports(row({ closedOn: "2026-11-20" }))).toEqual([]);
    expect(missingReports(row({ authentic: "yes" }))).toEqual([]);
    expect(missingReports(row({ authentic: "no" }))).toEqual(["notice", "gidep"]);
  });
});

describe("dueSuspectReminders", () => {
  it("works out the report date and stage, soonest first", () => {
    const due = dueSuspectReminders(
      [
        row(),
        row({ id: "s2", ref: "CF-002", awareOn: "2026-10-01" }),
        row({ id: "s3", ref: "CF-003", awareOn: "2026-12-01" }),
      ],
      "2026-12-20",
    );
    expect(due.map((d) => [d.ref, d.reportBy, d.daysLeft, d.stage])).toEqual([
      ["CF-002", "2026-11-30", -20, OVERDUE_STAGE],
      ["CF-001", "2026-12-31", 11, 14],
    ]);
  });

  it("ignores a bad date aware", () => {
    expect(dueSuspectReminders([row({ awareOn: "11/01/2026" })], "2026-12-20")).toEqual([]);
  });

  it("reads back far enough for the oldest overdue stage", () => {
    // 60 days to the report date plus 30 days of overdue notice.
    expect(oldestAwareInStage("2026-12-31")).toBe("2026-10-02");
    const edge = row({ awareOn: oldestAwareInStage("2026-12-31") });
    expect(dueSuspectReminders([edge], "2026-12-31")[0]?.daysLeft).toBe(-30);
  });
});

describe("suspectReportDates", () => {
  it("counts open items still to report per report date, oldest first", () => {
    const dates = suspectReportDates([
      row({ id: "a", awareOn: "2026-11-01" }),
      row({ id: "b", awareOn: "2026-11-01", notifiedOn: "2026-11-05" }), // GIDEP still to send
      row({ id: "c", awareOn: "2026-10-01" }),
      row({ id: "d", awareOn: "2026-10-15", closedOn: "2026-11-01" }),
      row({ id: "e", awareOn: "2026-10-15", authentic: "yes" }),
      row({
        id: "f",
        awareOn: "2026-10-20",
        notifiedOn: "2026-10-21",
        noGidepReason: "prime reports",
      }),
      row({ id: "g", awareOn: "2026-10-2x" }),
    ]);
    expect(dates).toEqual([
      { due: "2026-11-30", items: 1 },
      { due: "2026-12-31", items: 2 },
    ]);
  });

  it("is empty when nothing is open", () => {
    expect(suspectReportDates([])).toEqual([]);
  });
});
