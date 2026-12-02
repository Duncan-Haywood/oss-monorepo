// Job history sentences for the job's own terms and Texas notices, and the PATCH diff that decides
// whether a change is logged at all (changedKeys in ./job-history.ts). Guards added by the
// 2026-11-30 red-team run, whose mutants on these lines escaped every other suite.
import { describe, expect, it } from "vitest";
import { changedKeys, describeJobEvent } from "./job-history";

describe("changedKeys", () => {
  const before = { name: "Elm St", retainagePctBps: 1000, number: null, sortOrder: 3 };

  it("lists the keys whose value changed, sorted", () => {
    expect(changedKeys(before, { retainagePctBps: 500, name: "Oak St" })).toEqual([
      "name",
      "retainagePctBps",
    ]);
  });
  it("skips values sent back unchanged, undefined values and ignored keys", () => {
    expect(changedKeys(before, { name: "Elm St", retainagePctBps: undefined })).toEqual([]);
    expect(changedKeys(before, { sortOrder: 9 }, ["sortOrder"])).toEqual([]);
  });
  it("treats null and a missing value alike", () => {
    expect(changedKeys(before, { number: null, location: null })).toEqual([]);
    expect(changedKeys(before, { number: "J-12" })).toEqual(["number"]);
  });
});

describe("describeJobEvent: job terms", () => {
  it("names the contract sum change only when both sides are known", () => {
    expect(
      describeJobEvent("job_details_changed", {
        fields: ["originalContractSumCents"],
        beforeCents: 100_000_00,
        amountCents: 120_000_00,
      }),
    ).toContain("(contract sum $100,000.00 to $120,000.00)");
    const oneSided = describeJobEvent("job_details_changed", {
      fields: ["originalContractSumCents"],
      amountCents: 120_000_00,
    });
    expect(oneSided).toBe("Job terms changed: original contract sum");
  });
});

// Red-team 2026-12-02: a $0 change order must not read as a credit in parentheses.
describe("describeJobEvent: change order amounts", () => {
  it("shows a credit in parentheses and $0 and an add without them", () => {
    const text = (amountCents: number) =>
      describeJobEvent("change_order_deleted", { changeOrderNumber: "3", amountCents });
    expect(text(0)).not.toContain("(");
    expect(text(0)).toContain("$0.00");
    expect(text(-1250)).toContain("($12.50)");
    expect(text(1250)).not.toContain("(");
  });
});

describe("describeJobEvent: schedule of values", () => {
  it("names one added line by number, several by count", () => {
    expect(
      describeJobEvent("sov_lines_added", {
        count: 1,
        itemNumber: "3",
        description: "Rough-in",
        amountCents: 12_500_00,
      }),
    ).toBe("Line 3 (Rough-in) added to the schedule of values at $12,500.00");
    expect(describeJobEvent("sov_lines_added", { count: 2, amountCents: 20_000_00 })).toBe(
      "2 lines added to the schedule of values, $20,000.00 in all",
    );
  });

  it("states a retainage rate change as percentages, and other fields by label", () => {
    expect(
      describeJobEvent("sov_line_changed", {
        itemNumber: "3",
        fields: ["retainagePctBps", "description"],
        beforeRateBps: 1000,
        rateBps: 550,
      }),
    ).toBe("Line 3 changed: retainage 10% to 5.5%; description");
    expect(
      describeJobEvent("sov_line_changed", {
        itemNumber: "3",
        fields: ["retainagePctBps"],
        beforeRateBps: null,
        rateBps: 1250,
      }),
    ).toBe("Line 3 changed: retainage each application's rate to 12.5%");
  });
});

describe("describeJobEvent: Texas notices", () => {
  it("names each kind of notice", () => {
    expect(
      describeJobEvent("tx_notice_recorded", {
        txKind: "retainage",
        txRecipient: "owner",
        txMethod: "certified-mail",
        date: "2026-11-15",
      }),
    ).toBe(
      "Texas notice of claim for unpaid retainage to the owner by certified mail on 2026-11-15 recorded as sent",
    );
    expect(
      describeJobEvent("tx_notice_recorded", {
        txKind: "labor-materials",
        txWorkMonth: "September 2026",
        txRecipient: "original-contractor",
        date: "2026-11-15",
      }),
    ).toBe(
      "Texas notice of claim for September 2026 work to the original contractor on 2026-11-15 recorded as sent",
    );
  });
});

// Guards from the 2026-12-01 red-team run: the Florida return reason and the Miller Act claim
// amount in a notice's history sentence, whose mutants escaped every suite.
describe("describeJobEvent: Florida and Miller Act notices", () => {
  it("a returned Florida notice names the reason as § 713.18(3) words it", () => {
    const returned = (flReturnedAs: "refused" | "not-deliverable") =>
      describeJobEvent("fl_notice_returned_set", {
        flRecipient: "owner",
        flReturnedAs,
        date: "2026-11-02",
      });
    expect(returned("refused")).toBe(
      "Florida Notice to Owner to the owner: returned refused (§ 713.18(3)), served as of 2026-11-02",
    );
    expect(returned("not-deliverable")).toBe(
      "Florida Notice to Owner to the owner: returned undeliverable (§ 713.18(3)), served as of 2026-11-02",
    );
  });

  it("a Miller Act notice states the amount claimed only when one was entered", () => {
    const base = { millerMethod: "certified-mail" as const, date: "2026-11-15" };
    expect(describeJobEvent("miller_notice_recorded", { ...base, amountCents: 12_345_00 })).toBe(
      "Miller Act 90-day notice to the prime contractor recorded as sent by certified mail on 2026-11-15, claiming $12,345.00",
    );
    expect(describeJobEvent("miller_notice_recorded", base)).toBe(
      "Miller Act 90-day notice to the prime contractor recorded as sent by certified mail on 2026-11-15",
    );
  });
});
