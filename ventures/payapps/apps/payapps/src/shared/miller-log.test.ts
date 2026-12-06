// Miller Act notices sent (src/shared/miller-log.ts), worked by hand. The job is the public
// calculator's: a second-tier sub whose last day was Monday 2 March 2026, so the 90th day is
// Sunday 31 May and the notice is due Friday 29 May 2026 (src/shared/public-jobs.test.ts).
import { describe, expect, it } from "vitest";
import { lienDeadline } from "./lien-deadline";
import { millerNoticeGivenOn, millerNoticeTiming } from "./miller-log";

const DUE = "2026-05-29";

describe("millerNoticeTiming", () => {
  it("counts a mailed notice from delivery, not mailing", () => {
    const t = millerNoticeTiming({ method: "certified-mail", sentOn: "2026-05-26" }, DUE);
    expect(t.givenOn).toBeNull();
    expect(t.onTime).toBeNull();
    expect(t.text).toContain("Enter the delivery date");
    const d = millerNoticeTiming(
      { method: "certified-mail", sentOn: "2026-05-26", deliveredOn: "2026-05-29" },
      DUE,
    );
    expect(d.givenOn).toBe("2026-05-29");
    expect(d.onTime).toBe(true);
    expect(d.text).toBe(
      "Delivered 2026-05-29, within the 90 days (the notice was due by 2026-05-29, § 3133(b)(2)).",
    );
  });

  it("calls a delivery after the due date late, even when mailed in time", () => {
    const t = millerNoticeTiming(
      { method: "courier", sentOn: "2026-05-28", deliveredOn: "2026-06-01" },
      DUE,
    );
    expect(t.onTime).toBe(false);
    expect(t.text).toContain("after the notice was due on 2026-05-29");
  });

  it("takes a process server's day served as the day given", () => {
    const t = millerNoticeTiming({ method: "summons-manner", sentOn: "2026-05-20" }, DUE);
    expect(t.givenOn).toBe("2026-05-20");
    expect(t.onTime).toBe(true);
    expect(t.text.startsWith("Served 2026-05-20")).toBe(true);
  });

  it("flags another way and asks for the last day when there is no due date", () => {
    const t = millerNoticeTiming(
      { method: "other", sentOn: "2026-05-01", deliveredOn: "2026-05-02" },
      null,
    );
    expect(t.namedMethod).toBe(false);
    expect(t.onTime).toBeNull();
    expect(t.text).toContain("Save the last day");
    expect(t.text).toContain("third-party verification of delivery");
  });

  it("refuses bad dates and a delivery before the sending", () => {
    expect(() => millerNoticeTiming({ method: "courier", sentOn: "2026-02-30" }, DUE)).toThrow(
      RangeError,
    );
    expect(() =>
      millerNoticeTiming(
        { method: "courier", sentOn: "2026-05-10", deliveredOn: "2026-05-09" },
        DUE,
      ),
    ).toThrow("Delivered before it was sent");
  });

  it("takes a courier delivered the day it was sent", () => {
    const t = millerNoticeTiming(
      { method: "courier", sentOn: "2026-05-10", deliveredOn: "2026-05-10" },
      DUE,
    );
    expect(t.givenOn).toBe("2026-05-10");
    expect(t.onTime).toBe(true);
  });
});

describe("millerNoticeGivenOn", () => {
  it("takes the earliest on-time delivery by a named method", () => {
    expect(
      millerNoticeGivenOn(
        [
          { method: "certified-mail", sentOn: "2026-05-01" },
          { method: "other", sentOn: "2026-04-01", deliveredOn: "2026-04-02" },
          { method: "courier", sentOn: "2026-05-20", deliveredOn: "2026-05-21" },
          { method: "registered-mail", sentOn: "2026-05-10", deliveredOn: "2026-05-14" },
          { method: "courier", sentOn: "2026-05-28", deliveredOn: "2026-06-02" },
        ],
        DUE,
      ),
    ).toBe("2026-05-14");
    expect(
      millerNoticeGivenOn(
        [{ method: "courier", sentOn: "2026-05-28", deliveredOn: "2026-06-02" }],
        DUE,
      ),
    ).toBeNull();
  });
});

describe("lienDeadline with a notice recorded", () => {
  const job = {
    state: "VA",
    publicOwner: "federal" as const,
    millerTier: "second" as const,
    lastFurnishedOn: "2026-03-02",
  };

  it("moves on to the suit date once a notice is delivered on time", () => {
    const r = lienDeadline({
      ...job,
      millerNotices: [
        { method: "certified-mail", sentOn: "2026-05-12", deliveredOn: "2026-05-14" },
      ],
    });
    if (r.kind !== "deadline") throw new Error(r.kind);
    expect(r.deadline.label).toBe("Miller Act suit deadline");
    expect(r.deadline.dueOn).toBe("2027-03-02");
    expect(r.deadline.citation).toBe("40 U.S.C. § 3133(b)(4)");
    expect(r.deadline.notes[0]).toContain("recorded as delivered to the prime on 2026-05-14");
  });

  it("keeps the notice date while delivery is unknown or late", () => {
    for (const n of [
      { method: "certified-mail" as const, sentOn: "2026-05-12" },
      { method: "courier" as const, sentOn: "2026-05-28", deliveredOn: "2026-06-01" },
    ]) {
      const r = lienDeadline({ ...job, millerNotices: [n] });
      if (r.kind !== "deadline") throw new Error(r.kind);
      expect(r.deadline.label).toBe("Miller Act notice deadline");
      expect(r.deadline.dueOn).toBe(DUE);
    }
  });
});
