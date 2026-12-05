import { describe, expect, it } from "vitest";
import {
  TX_MAX_REMINDERS,
  type TxAffidavitSend,
  type TxAppBalance,
  type TxRetainageDates,
  txAffidavitMonths,
  txAffidavitNoticeLines,
  txBilledMonths,
  txNoticeTexts,
  txRetainageDeadlines,
  txRetainageTexts,
  txUnpaidMonths,
  txWorkAffidavit,
  txWorkAffidavitTexts,
} from "./tx-notices";

const app = (
  n: number,
  from: string,
  to: string,
  remaining: number,
  sent = true,
): TxAppBalance => ({
  number: n,
  sent,
  periodFrom: from,
  periodTo: to,
  remainingCents: remaining,
});

describe("Texas unpaid months from pay apps", () => {
  it("lists each month a sent pay app with a balance covers, oldest first", () => {
    const months = txUnpaidMonths(
      [
        app(1, "2026-08-01", "2026-08-31", 0), // paid
        app(2, "2026-09-25", "2026-10-24", 1_200_000), // straddles September and October
        app(3, "2026-10-25", "2026-11-24", 800_000),
        app(4, "2026-11-25", "2026-12-24", 500_000, false), // draft
      ],
      [],
      false,
    );
    expect(months.map((m) => [m.workMonth, m.payAppNumbers, m.unpaidCents])).toEqual([
      ["2026-09", [2], 1_200_000],
      ["2026-10", [2, 3], 2_000_000],
      ["2026-11", [3], 800_000],
    ]);
    // November 2026: 15 February 2027 is Presidents' Day, so the 16th (§ 53.003(e)).
    expect(months[2]).toMatchObject({
      statutory: "2027-02-15",
      dueOn: "2027-02-16",
      holidays: ["Presidents' Day"],
    });
    expect(months[0]?.missing).toEqual(["owner", "original-contractor"]);
  });

  it("keeps the newest 12 months of a period longer than a year, so the notices still due survive", () => {
    // Red team 2026-11-29: a first pay app billed from the job's start (January 2025) to March 2026
    // kept January to December 2025 and dropped January to March 2026, whose notices were still due.
    const months = txUnpaidMonths([app(1, "2025-01-01", "2026-03-31", 900_000)], [], false);
    expect(months).toHaveLength(12);
    expect(months[0]?.workMonth).toBe("2025-04");
    expect(months.at(-1)).toMatchObject({ workMonth: "2026-03", dueOn: "2026-06-15" });
    // A period of exactly twelve months keeps them all.
    const year = txUnpaidMonths([app(1, "2025-04-01", "2026-03-31", 900_000)], [], false);
    expect(year.map((m) => m.workMonth)).toEqual(months.map((m) => m.workMonth));
  });

  it("a recorded notice clears its recipient for its month only; retainage notices do not count", () => {
    const months = txUnpaidMonths(
      [app(2, "2026-09-01", "2026-10-31", 1_000)],
      [
        { kind: "labor-materials", workMonth: "2026-09", recipient: "owner" },
        { kind: "labor-materials", workMonth: "2026-10", recipient: "owner" },
        { kind: "labor-materials", workMonth: "2026-10", recipient: "original-contractor" },
        { kind: "retainage", workMonth: null, recipient: "original-contractor" },
      ],
      true,
    );
    expect(months.map((m) => m.missing)).toEqual([["original-contractor"], []]);
    // Residential: the 15th of the second month (§ 53.056(a-1)(2)).
    expect(months[0]?.dueOn).toBe("2026-11-16"); // 15 November 2026 is a Sunday
  });
});

describe("Texas notice reminders", () => {
  const months = txUnpaidMonths([app(5, "2026-09-01", "2026-09-30", 1_234_500)], [], false);
  // September 2026 work: due 15 December 2026 (a Tuesday).

  it("starts 30 days before, counts down, and names who still needs one", () => {
    expect(txNoticeTexts(months, "2026-11-14")).toEqual([]);
    const [t] = txNoticeTexts(months, "2026-11-15");
    expect(t).toBe(
      "Texas notice of claim for September 2026 work (pay app 5, $12,345.00 unpaid) is due in 30 days, by 2026-12-15, and none is recorded for the owner and the original contractor. Mailed by certified mail, it complies the day it is deposited (Tex. Prop. Code § 53.003(c)); without it the lien for that month's work is not valid (§ 53.056(a)).",
    );
    expect(txNoticeTexts(months, "2026-12-14")[0]).toContain("is due tomorrow, by 2026-12-15");
    expect(txNoticeTexts(months, "2026-12-15")[0]).toContain("is due today");
  });

  it("says when one was missed, for 30 days, then drops it", () => {
    expect(txNoticeTexts(months, "2026-12-16")[0]).toMatch(
      /^Texas notice of claim for September 2026 work .* was due 2026-12-15 and none is recorded/,
    );
    expect(txNoticeTexts(months, "2027-01-14")).toHaveLength(1);
    expect(txNoticeTexts(months, "2027-01-15")).toEqual([]);
  });

  it("says nothing once both are recorded, names the holiday a date rolled past, and caps the list", () => {
    const done = txUnpaidMonths(
      [app(5, "2026-09-01", "2026-09-30", 100)],
      [
        { kind: "labor-materials", workMonth: "2026-09", recipient: "owner" },
        { kind: "labor-materials", workMonth: "2026-09", recipient: "original-contractor" },
      ],
      false,
    );
    expect(txNoticeTexts(done, "2026-12-01")).toEqual([]);
    const nov = txUnpaidMonths([app(6, "2026-11-01", "2026-11-30", 100)], [], false);
    expect(txNoticeTexts(nov, "2027-02-01")[0]).toContain(
      "by 2027-02-16, moved past Presidents' Day",
    );
    const many = txUnpaidMonths([app(7, "2026-06-01", "2026-11-30", 100)], [], true);
    expect(many).toHaveLength(6);
    expect(txNoticeTexts(many, "2026-12-20").length).toBeLessThanOrEqual(TX_MAX_REMINDERS);
  });
});

// Weekdays checked by hand from 1 January 2027, a Friday.
const dates = (d: Partial<TxRetainageDates>): TxRetainageDates => ({
  contractEndedOn: null,
  originalEndedOn: null,
  originalEndedHow: null,
  ...d,
});
const RET = (recipient: "owner" | "original-contractor") => ({
  kind: "retainage" as const,
  workMonth: null,
  recipient,
});

describe("Texas retainage deadlines (§§ 53.057(a-1), 53.052(d))", () => {
  it("nothing until a date that starts the clock is saved", () => {
    expect(txRetainageDeadlines(dates({}), [])).toEqual({
      notice: null,
      affidavit: null,
      filed: null,
    });
    // A completed original contract gives the affidavit date but does not start the notice.
    const d = txRetainageDeadlines(
      dates({ originalEndedOn: "2027-03-01", originalEndedHow: "completed" }),
      [],
    );
    expect(d.notice).toBeNull();
    expect(d.affidavit?.due).toBe("2027-06-15");
  });

  it("30 days after this company's contract ended (Friday 9 April 2027)", () => {
    const d = txRetainageDeadlines(dates({ contractEndedOn: "2027-03-10" }), []);
    expect(d.notice).toMatchObject({
      statutory: "2027-04-09",
      due: "2027-04-09",
      basis: "claimant",
      missing: ["owner", "original-contractor"],
    });
    expect(d.affidavit).toBeNull();
  });

  it("an earlier terminated or abandoned original contract wins; a completed one does not", () => {
    for (const how of ["terminated", "abandoned"] as const) {
      const d = txRetainageDeadlines(
        dates({
          contractEndedOn: "2027-03-10",
          originalEndedOn: "2027-03-01",
          originalEndedHow: how,
        }),
        [],
      );
      expect(d.notice).toMatchObject({ due: "2027-03-31", basis: "original" });
    }
    const done = txRetainageDeadlines(
      dates({
        contractEndedOn: "2027-03-10",
        originalEndedOn: "2027-03-01",
        originalEndedHow: "completed",
      }),
      [],
    );
    expect(done.notice).toMatchObject({ due: "2027-04-09", basis: "claimant" });
    // A terminated original contract alone starts the notice too.
    const alone = txRetainageDeadlines(
      dates({ originalEndedOn: "2027-03-01", originalEndedHow: "terminated" }),
      [],
    );
    expect(alone.notice).toMatchObject({ due: "2027-03-31", basis: "original" });
    // A later termination does not move the notice past the claimant's own 30 days.
    const later = txRetainageDeadlines(
      dates({
        contractEndedOn: "2027-03-10",
        originalEndedOn: "2027-03-20",
        originalEndedHow: "terminated",
      }),
      [],
    );
    expect(later.notice).toMatchObject({ due: "2027-04-09", basis: "claimant" });
  });

  it("rolls past a legal holiday and a weekend (§ 53.003(e))", () => {
    const n = txRetainageDeadlines(dates({ contractEndedOn: "2027-05-01" }), []).notice;
    expect(n).toMatchObject({
      statutory: "2027-05-31",
      due: "2027-06-01",
      holidays: ["Memorial Day"],
    });
    const a = txRetainageDeadlines(
      dates({ originalEndedOn: "2027-05-20", originalEndedHow: "completed" }),
      [],
    ).affidavit;
    expect(a).toMatchObject({ statutory: "2027-08-15", due: "2027-08-16", holidays: [] });
  });

  it("monthly notices do not count; a retainage notice clears its recipient", () => {
    const d = txRetainageDeadlines(dates({ contractEndedOn: "2027-03-10" }), [
      { kind: "labor-materials", workMonth: "2027-02", recipient: "owner" },
      RET("original-contractor"),
    ]);
    expect(d.notice?.missing).toEqual(["owner"]);
  });

  it("a date that does not parse gives no deadline rather than an error", () => {
    expect(txRetainageDeadlines(dates({ contractEndedOn: "2027-02-30" }), []).notice).toBeNull();
  });
});

describe("Texas retainage reminders", () => {
  const d = txRetainageDeadlines(
    dates({
      contractEndedOn: "2027-03-10",
      originalEndedOn: "2027-03-10",
      originalEndedHow: "completed",
    }),
    [],
  );

  it("say nothing without retainage held", () => {
    expect(txRetainageTexts(d, 0, "2027-04-01")).toEqual([]);
  });

  it("the notice from the day it is saved, then 30 days after a missed date", () => {
    const [t] = txRetainageTexts(d, 1_250_000, "2027-03-12");
    expect(t).toBe(
      "Texas notice of claim for unpaid retainage ($12,500.00 held) is due in 28 days, by 2027-04-09, 30 days after your contract ended, and none is recorded for the owner and the original contractor. Unless the retainage was already claimed in a monthly notice, the retainage lien is not valid without it (Tex. Prop. Code § 53.057(a), (a-1)).",
    );
    expect(txRetainageTexts(d, 100, "2027-04-08")[0]).toContain("is due tomorrow, by 2027-04-09");
    expect(txRetainageTexts(d, 100, "2027-04-09")[0]).toContain("is due today");
    expect(txRetainageTexts(d, 100, "2027-04-10")[0]).toMatch(
      /^Texas notice of claim for unpaid retainage \(\$1\.00 held\) was due 2027-04-09/,
    );
    expect(txRetainageTexts(d, 100, "2027-05-09")).toHaveLength(1);
    expect(txRetainageTexts(d, 100, "2027-05-10")).toEqual([]);
  });

  it("names only who is missing, and stops once both are recorded", () => {
    const one = txRetainageDeadlines(dates({ contractEndedOn: "2027-03-10" }), [RET("owner")]);
    expect(txRetainageTexts(one, 100, "2027-04-01")[0]).toContain(
      "none is recorded for the original contractor.",
    );
    const both = txRetainageDeadlines(dates({ contractEndedOn: "2027-03-10" }), [
      RET("owner"),
      RET("original-contractor"),
    ]);
    expect(txRetainageTexts(both, 100, "2027-04-01")).toEqual([]);
  });

  it("the affidavit in the 30 days up to its date, even after the notices are sent", () => {
    // Original contract completed 10 March 2027: the affidavit is due 15 June 2027 (a Tuesday).
    const sent = txRetainageDeadlines(
      dates({
        contractEndedOn: "2027-03-10",
        originalEndedOn: "2027-03-10",
        originalEndedHow: "completed",
      }),
      [RET("owner"), RET("original-contractor")],
    );
    expect(txRetainageTexts(sent, 100, "2027-05-15")).toEqual([]);
    expect(txRetainageTexts(sent, 100, "2027-05-16")).toEqual([
      "Texas lien affidavit for retainage ($1.00 held): if the retainage is still unpaid, the affidavit must be filed with the county clerk in 30 days, by 2027-06-15 (Tex. Prop. Code § 53.052(d)), and notice of it sent as § 53.055 requires.",
    ]);
    expect(txRetainageTexts(sent, 100, "2027-06-15")[0]).toContain("county clerk today");
    expect(txRetainageTexts(sent, 100, "2027-06-16")).toEqual([]);
  });
});

const COPY = (recipient: "owner" | "original-contractor") => ({
  kind: "affidavit-copy" as const,
  workMonth: null,
  recipient,
});

describe("Texas retainage lien affidavit filed (§§ 53.055, 53.158(a))", () => {
  // Original contract completed 10 March 2027: the affidavit is due Tuesday 15 June 2027.
  const ended = {
    contractEndedOn: "2027-03-10",
    originalEndedOn: "2027-03-10",
    originalEndedHow: "completed" as const,
  };
  const notices = [RET("owner"), RET("original-contractor")];

  it("the filing stops the reminder to file and starts the copies' five days", () => {
    // Filed Tuesday 1 June 2027: the fifth day is Sunday 6 June, so Monday 7 June.
    const d = txRetainageDeadlines(dates({ ...ended, affidavitFiledOn: "2027-06-01" }), notices);
    expect(d.filed).toMatchObject({
      filedOn: "2027-06-01",
      late: false,
      copy: {
        statutory: "2027-06-06",
        due: "2027-06-07",
        missing: ["owner", "original-contractor"],
      },
      suit: { due: "2028-06-15" },
    });
    expect(txRetainageTexts(d, 100, "2027-06-01")).toEqual([
      "Texas lien affidavit for retainage filed 2027-06-01: send a copy to the owner and the original contractor in 6 days, by 2027-06-07 (Tex. Prop. Code § 53.055), and record it on the job.",
    ]);
    // Before the filing day nothing about copies; and no "must be filed" text either.
    expect(txRetainageTexts(d, 100, "2027-05-31")).toEqual([]);
    expect(txRetainageTexts(d, 100, "2027-06-08")[0]).toMatch(
      /its copy to the owner and the original contractor was due 2027-06-07 and none is recorded/,
    );
    expect(txRetainageTexts(d, 100, "2027-07-07")).toHaveLength(1);
    expect(txRetainageTexts(d, 100, "2027-07-08")).toEqual([]);
  });

  it("names who has no copy recorded, and stops once both are", () => {
    const one = txRetainageDeadlines(dates({ ...ended, affidavitFiledOn: "2027-06-01" }), [
      ...notices,
      COPY("owner"),
    ]);
    expect(txRetainageTexts(one, 100, "2027-06-02")[0]).toContain(
      "send a copy to the original contractor in 5 days",
    );
    const both = txRetainageDeadlines(dates({ ...ended, affidavitFiledOn: "2027-06-01" }), [
      ...notices,
      COPY("owner"),
      COPY("original-contractor"),
    ]);
    expect(txRetainageTexts(both, 100, "2027-06-02")).toEqual([]);
    // A retainage notice does not count as a copy, nor a copy as a retainage notice.
    expect(both.notice?.missing).toEqual([]);
    const copiesOnly = txRetainageDeadlines(dates({ ...ended, affidavitFiledOn: "2027-06-01" }), [
      COPY("owner"),
    ]);
    expect(copiesOnly.notice?.missing).toEqual(["owner", "original-contractor"]);
    expect(copiesOnly.filed?.copy.missing).toEqual(["original-contractor"]);
  });

  it("the suit in the 60 days up to the first anniversary of the last day to file", () => {
    const d = txRetainageDeadlines(dates({ ...ended, affidavitFiledOn: "2027-06-01" }), [
      ...notices,
      COPY("owner"),
      COPY("original-contractor"),
    ]);
    expect(txRetainageTexts(d, 1_250_000, "2028-04-15")).toEqual([]);
    expect(txRetainageTexts(d, 1_250_000, "2028-04-16")).toEqual([
      "Texas retainage lien ($12,500.00 held): a suit to foreclose it must be brought by 2028-06-15, in 60 days, the first anniversary of the last day to file the affidavit (Tex. Prop. Code § 53.158(a)), unless the record owner agreed in writing to extend it and the agreement was recorded. Talk to a construction lawyer.",
    ]);
    expect(txRetainageTexts(d, 1_250_000, "2028-06-15")[0]).toContain("by 2028-06-15, today");
    expect(txRetainageTexts(d, 1_250_000, "2028-06-16")).toEqual([]);
    // Retainage paid: nothing.
    expect(txRetainageTexts(d, 0, "2028-06-01")).toEqual([]);
  });

  it("a filing after the § 53.052(d) date is late; without the original contract's end, no suit date", () => {
    const late = txRetainageDeadlines(dates({ ...ended, affidavitFiledOn: "2027-06-16" }), notices);
    expect(late.filed?.late).toBe(true);
    const unknown = txRetainageDeadlines(
      dates({ contractEndedOn: "2027-03-10", affidavitFiledOn: "2027-06-01" }),
      [],
    );
    expect(unknown.filed).toMatchObject({ late: null, suit: null, copy: { due: "2027-06-07" } });
    expect(txRetainageDeadlines(dates({ affidavitFiledOn: "June 1" }), []).filed).toBeNull();
  });
});

const WORK_COPY = (recipient: "owner" | "original-contractor") => ({
  kind: "lien-affidavit-copy" as const,
  workMonth: null,
  recipient,
});

describe("Texas lien affidavit for unpaid work (§§ 53.052(b)-(c), 53.055, 53.158(a))", () => {
  // Last work Wednesday 10 March 2027: the 15th day of the fourth month after March is Thursday
  // 15 July 2027; residential, the third month, Tuesday 15 June 2027.
  const last = { lastFurnishedOn: "2027-03-10", filedOn: null };

  it("dates the affidavit from the last day of work, a month earlier on a residential job", () => {
    expect(txWorkAffidavit(last, false, []).affidavit).toMatchObject({
      statutory: "2027-07-15",
      due: "2027-07-15",
    });
    expect(txWorkAffidavit(last, true, []).affidavit?.due).toBe("2027-06-15");
    expect(
      txWorkAffidavit({ lastFurnishedOn: null, filedOn: null }, false, []).affidavit,
    ).toBeNull();
    // Not filed: nothing here (the job's lien deadline line reminds to file).
    expect(txWorkAffidavitTexts(txWorkAffidavit(last, false, []), 500_000, "2027-07-01")).toEqual(
      [],
    );
  });

  it("the filing starts the copies' five days, counted only from its own copies", () => {
    // Filed Thursday 1 July 2027: the fifth day is Tuesday 6 July (5 July, the Monday, is not a
    // Texas legal holiday; 4 July is a Sunday and the statute counts calendar days).
    const filed = { ...last, filedOn: "2027-07-01" };
    // A retainage copy does not count for this affidavit.
    const d = txWorkAffidavit(filed, false, [
      { kind: "affidavit-copy", workMonth: null, recipient: "owner" },
    ]);
    expect(d.filed).toMatchObject({
      filedOn: "2027-07-01",
      late: false,
      copy: { statutory: "2027-07-06", missing: ["owner", "original-contractor"] },
    });
    expect(d.filed?.copy).toMatchObject({ due: "2027-07-06", holidays: [] });
    expect(txWorkAffidavitTexts(d, 500_000, "2027-07-01")).toEqual([
      "Texas lien affidavit for unpaid work filed 2027-07-01: send a copy to the owner and the original contractor in 5 days, by 2027-07-06 (Tex. Prop. Code § 53.055), and record it on the job.",
    ]);
    const one = txWorkAffidavit(filed, false, [WORK_COPY("owner")]);
    expect(one.filed?.copy.missing).toEqual(["original-contractor"]);
    const both = txWorkAffidavit(filed, false, [
      WORK_COPY("owner"),
      WORK_COPY("original-contractor"),
    ]);
    expect(txWorkAffidavitTexts(both, 500_000, "2027-07-02")).toEqual([]);
    // Missed: said for 30 days after, then dropped.
    expect(txWorkAffidavitTexts(one, 500_000, "2027-07-20")[0]).toContain(
      "its copy to the original contractor was due",
    );
    expect(txWorkAffidavitTexts(one, 500_000, "2027-09-01")).toEqual([]);
    // Paid in full: nothing.
    expect(txWorkAffidavitTexts(one, 0, "2027-07-02")).toEqual([]);
  });

  it("the suit in the 60 days up to the first anniversary of the last day to file", () => {
    const d = txWorkAffidavit({ ...last, filedOn: "2027-07-01" }, false, [
      WORK_COPY("owner"),
      WORK_COPY("original-contractor"),
    ]);
    // 15 July 2028 is a Saturday: § 53.003(e) moves it to Monday 17 July.
    expect(d.filed?.suit).toMatchObject({ statutory: "2028-07-15", due: "2028-07-17" });
    expect(txWorkAffidavitTexts(d, 500_000, "2028-05-17")).toEqual([]);
    expect(txWorkAffidavitTexts(d, 500_000, "2028-05-18")).toEqual([
      "Texas lien for unpaid work ($5,000.00 owed): a suit to foreclose it must be brought by 2028-07-17, in 60 days, the first anniversary of the last day to file the affidavit (Tex. Prop. Code § 53.158(a)), unless the record owner agreed in writing to extend it and the agreement was recorded. Talk to a construction lawyer.",
    ]);
    expect(txWorkAffidavitTexts(d, 500_000, "2028-07-18")).toEqual([]);
  });

  it("a filing after the date is late; without a last day of work, no suit date", () => {
    expect(txWorkAffidavit({ ...last, filedOn: "2027-07-16" }, false, []).filed?.late).toBe(true);
    expect(txWorkAffidavit({ ...last, filedOn: "2027-07-16" }, true, []).filed?.late).toBe(true);
    expect(txWorkAffidavit({ ...last, filedOn: "2027-07-15" }, false, []).filed?.late).toBe(false);
    const unknown = txWorkAffidavit({ lastFurnishedOn: null, filedOn: "2027-07-01" }, false, []);
    expect(unknown.filed).toMatchObject({ late: null, suit: null });
    expect(
      txWorkAffidavit({ lastFurnishedOn: null, filedOn: "July 1" }, false, []).filed,
    ).toBeNull();
  });
});

describe("the lien affidavit's items 3 and 8 (§ 53.054(a)(3), (8))", () => {
  const send = (over: Partial<TxAffidavitSend>): TxAffidavitSend => ({
    kind: "labor-materials",
    workMonth: "2026-03",
    recipient: "owner",
    sentOn: "2026-05-12",
    method: "certified-mail",
    tracking: null,
    ...over,
  });

  it("names the unpaid months oldest first, and nothing when none", () => {
    expect(txAffidavitMonths([{ workMonth: "2026-03" }, { workMonth: "2026-04" }])).toBe(
      "March 2026, April 2026",
    );
    expect(txAffidavitMonths([])).toBe("");
  });

  it("lists only notices of claim sent to the owner, oldest first, with date and method", () => {
    const lines = txAffidavitNoticeLines([
      send({ workMonth: "2026-04", sentOn: "2026-06-10", tracking: "9407 1118" }),
      send({}),
      // Not to the owner, and not a notice of claim: neither is listed.
      send({ recipient: "original-contractor", sentOn: "2026-05-11" }),
      send({ kind: "lien-affidavit-copy", workMonth: null, sentOn: "2026-08-01" }),
      send({ kind: "affidavit-copy", workMonth: null, sentOn: "2026-08-02" }),
      send({
        kind: "retainage",
        workMonth: null,
        sentOn: "2026-07-01",
        method: "in-person",
      }),
    ]);
    expect(lines.split("\n")).toEqual([
      "2026-05-12: notice of claim for unpaid labor or materials, March 2026 work, sent by certified mail",
      "2026-06-10: notice of claim for unpaid labor or materials, April 2026 work, sent by certified mail (9407 1118)",
      "2026-07-01: notice of claim for unpaid retainage, sent in person",
    ]);
    expect(txAffidavitNoticeLines([send({ recipient: "original-contractor" })])).toBe("");
  });
});

describe("the retainage affidavit's billed months (§ 53.054(a)(3))", () => {
  it("lists every month a sent pay app bills, paid or not, once each; drafts are left out", () => {
    const apps: TxAppBalance[] = [
      {
        number: 1,
        sent: true,
        periodFrom: "2026-03-01",
        periodTo: "2026-03-31",
        remainingCents: 0,
      },
      {
        number: 2,
        sent: true,
        periodFrom: "2026-04-15",
        periodTo: "2026-05-14",
        remainingCents: 900,
      },
      {
        number: 3,
        sent: true,
        periodFrom: "2026-05-15",
        periodTo: "2026-05-31",
        remainingCents: 0,
      },
      {
        number: 4,
        sent: false,
        periodFrom: "2026-06-01",
        periodTo: "2026-06-30",
        remainingCents: 5,
      },
    ];
    expect(txBilledMonths(apps).map((m) => m.workMonth)).toEqual(["2026-03", "2026-04", "2026-05"]);
    expect(txAffidavitMonths(txBilledMonths(apps))).toBe("March 2026, April 2026, May 2026");
    expect(txBilledMonths([])).toEqual([]);
  });
});
