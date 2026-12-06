// State payment bond claims on public work (src/shared/public-jobs.ts, stateBondClaim), worked by
// hand from each statute's text (read 2026-11-27, ventures/pay-app-guides/sources/
// state-bond-claims.txt). The example: a sub whose last day on the job was Friday 10 July 2026,
// on work the public body accepted on Monday 14 December 2026.
import { describe, expect, it } from "vitest";
import { isCalendarDate } from "./calendar-date";
import { stateBondText } from "./lien-deadline";
import { isCalendarDay, STATE_BOND_RULES, STATE_BOND_STATES, stateBondClaim } from "./public-jobs";

const LAST = "2026-07-10";
const ACCEPTED = "2026-12-14";

function checked(
  state: string,
  tier: "first" | "second" | "remote" | null,
  acceptedOn: string | null = null,
) {
  const r = stateBondClaim(state, { tier, lastFurnishedOn: LAST, acceptedOn });
  if (r?.kind !== "checked") throw new Error(`expected ${state} to be checked`);
  return r;
}
const dueOf = (r: ReturnType<typeof checked>, citation: string) =>
  r.steps.find((s) => s.citation === citation)?.dueOn;

describe("state bond claims", () => {
  it("covers the forty-three states and the District read, each with a statute link on its legislature's site", () => {
    expect(STATE_BOND_STATES).toEqual([
      "AK",
      "AL",
      "AR",
      "AZ",
      "CA",
      "CO",
      "CT",
      "DC",
      "DE",
      "FL",
      "HI",
      "IA",
      "ID",
      "KS",
      "KY",
      "LA",
      "MA",
      "MD",
      "ME",
      "MI",
      "MN",
      "MO",
      "MS",
      "MT",
      "NC",
      "ND",
      "NE",
      "NJ",
      "NM",
      "NV",
      "NY",
      "OH",
      "OK",
      "OR",
      "PA",
      "RI",
      "SC",
      "SD",
      "TX",
      "UT",
      "VA",
      "WA",
      "WV",
      "WY",
    ]);
    for (const s of STATE_BOND_STATES) {
      const rule = STATE_BOND_RULES[s];
      expect(rule?.url).toMatch(/^https:\/\//);
      expect([
        "2026-11-27",
        "2026-11-28",
        "2026-11-29",
        "2026-12-01",
        "2026-12-03",
        "2026-12-05",
        "2026-12-06",
      ]).toContain(rule?.checkedOn);
    }
  });

  it("Pennsylvania: a 90-day notice for a sub's sub under both statutes; the one-year suit is not dated", () => {
    const r = checked("PA", "second", ACCEPTED);
    // 10 July + 90 days = Thursday 8 October 2026.
    expect(dueOf(r, "Act 385 \u00a7 4(b); 62 Pa.C.S. \u00a7 903(d)(2)")).toBe("2026-10-08");
    const suit = r.steps.find((s) => s.citation === "42 Pa.C.S. \u00a7 5523(3)");
    // Even with acceptance entered, the statute names no day to count from.
    expect(suit?.dueOn).toBeNull();
    expect(suit?.waitsFor).toMatch(/accrued/);
    expect(r.dated.map((s) => s.citation)).toEqual([
      "Act 385 \u00a7 4(b); 62 Pa.C.S. \u00a7 903(d)(2)",
    ]);
    expect(checked("PA", "first").steps.map((s) => s.citation)).toEqual([
      "42 Pa.C.S. \u00a7 5523(3)",
    ]);
    expect(STATE_BOND_RULES.PA?.url).toMatch(/^https:\/\/www\.palegis\.us\//);
  });

  it("New Jersey: a sub's sub notifies before work; the statement and the suit both by one year from the last day", () => {
    const r = checked("NJ", "second");
    const before = r.steps.find((s) => s.citation === "N.J.S.A. 2A:44-145 (notice before work)");
    expect(before?.who).toBe("not-prime");
    expect(before?.dueOn).toBeNull();
    expect(before?.waitsFor).toMatch(/start work/);
    // One year from Friday 10 July 2026 is Saturday 10 July 2027: the Friday before.
    const statement = r.steps.find((s) => s.citation === "N.J.S.A. 2A:44-145");
    expect(statement?.statutoryOn).toBe("2027-07-10");
    expect(statement?.dueOn).toBe("2027-07-09");
    expect(dueOf(r, "N.J.S.A. 2A:44-146")).toBe("2027-07-09");
    expect(checked("NJ", "first").steps.every((s) => s.who === "all")).toBe(true);
    expect(STATE_BOND_RULES.NJ?.notes.join(" ")).toMatch(/90 days after both/);
  });

  it("Virginia: 90-day notice for a sub's sub, one-year suit for everyone", () => {
    const r = checked("VA", "second");
    // 10 July + 90 days = Thursday 8 October 2026.
    expect(dueOf(r, "Va. Code § 2.2-4341(B)")).toBe("2026-10-08");
    // 10 July 2027 is a Saturday: due the Friday before.
    const suit = r.steps.find((s) => s.citation === "Va. Code § 2.2-4341(C)");
    expect(suit?.statutoryOn).toBe("2027-07-10");
    expect(suit?.dueOn).toBe("2027-07-09");
    expect(r.dated[0]?.citation).toBe("Va. Code § 2.2-4341(B)");
  });

  it("a sub in contract with the prime gets no notice steps", () => {
    const r = checked("VA", "first");
    expect(r.steps.map((s) => s.citation)).toEqual(["Va. Code § 2.2-4341(C)"]);
    expect(checked("AZ", "first").steps.every((s) => s.who === "all")).toBe(true);
  });

  it("New York: 120 days, moved off a Saturday; the suit waits for acceptance", () => {
    const r = checked("NY", "second");
    const notice = r.steps.find((s) => s.citation === "N.Y. State Fin. Law § 137(3)");
    // 10 July + 120 days = Saturday 7 November 2026 -> Friday 6 November.
    expect(notice?.statutoryOn).toBe("2026-11-07");
    expect(notice?.dueOn).toBe("2026-11-06");
    const suit = r.steps.find((s) => s.citation === "N.Y. State Fin. Law § 137(4)(b)");
    expect(suit?.dueOn).toBeNull();
    expect(suit?.waitsFor).toMatch(/accepted/);
    expect(dueOf(checked("NY", "second", ACCEPTED), "N.Y. State Fin. Law § 137(4)(b)")).toBe(
      "2027-12-14",
    );
  });

  it("Texas: the 15th of the 2nd and 3rd months after the last month, retainage 90 days after completion", () => {
    const r = checked("TX", "second", ACCEPTED);
    expect(dueOf(r, "Tex. Gov't Code § 2253.047(c)")).toBe("2026-09-15");
    expect(dueOf(r, "Tex. Gov't Code § 2253.041")).toBe("2026-10-15");
    // § 2253.046 counts from final completion of the contract, which falls between the sub's last
    // day and the acceptance: the earlier day, 10 July + 90 = Thursday 8 October, is never late.
    expect(dueOf(r, "Tex. Gov't Code § 2253.046")).toBe("2026-10-08");
    // With only the acceptance known: 14 December + 90 = Sunday 14 March 2027 -> Friday 12 March.
    const accOnly = stateBondClaim("TX", {
      tier: "second",
      lastFurnishedOn: null,
      acceptedOn: ACCEPTED,
    });
    if (accOnly?.kind !== "checked") throw new Error("expected checked");
    expect(dueOf(accOnly, "Tex. Gov't Code § 2253.046")).toBe("2027-03-12");
    // The suit runs from the day the notice is mailed, which PayApps does not know.
    const suit = r.steps.find((s) => s.citation === "Tex. Gov't Code § 2253.078(b)");
    expect(suit?.dueOn).toBeNull();
    // A November last day rolls into the next year.
    const nov = stateBondClaim("TX", {
      tier: "second",
      lastFurnishedOn: "2026-11-30",
      acceptedOn: null,
    });
    if (nov?.kind !== "checked") throw new Error("expected checked");
    expect(nov.steps[0]?.dueOn).toBe("2027-01-15");
    // 15 February 2027 is Washington's Birthday (a federal holiday): the Friday before.
    expect(nov.steps[1]?.statutoryOn).toBe("2027-02-15");
    expect(nov.steps[1]?.dueOn).toBe("2027-02-12");
  });

  it("Florida, Arizona and North Carolina count from the last day", () => {
    const fl = checked("FL", "second");
    expect(dueOf(fl, "Fla. Stat. § 255.05(10)")).toBe("2027-07-09");
    expect(fl.steps.find((s) => s.act.startsWith("Serve a sworn notice"))?.dueOn).toBe(
      "2026-10-08",
    );
    // The 45-day notice runs from the first day, which PayApps does not keep.
    expect(fl.steps[0]?.dueOn).toBeNull();
    expect(dueOf(checked("AZ", "second"), "A.R.S. § 34-223(A)(2)")).toBe("2026-10-08");
    // 120 days = Saturday 7 November -> Friday 6 November.
    expect(dueOf(checked("NC", "second"), "N.C. Gen. Stat. § 44A-27(b)")).toBe("2026-11-06");
  });

  it("Massachusetts: 65 days, moved off a Sunday; the petition within a year", () => {
    const r = checked("MA", "second");
    const notice = r.steps.find((s) => s.citation === "Mass. Gen. Laws ch. 149, § 29, par. 3");
    // 10 July + 65 days = Sunday 13 September 2026 -> Friday 11 September.
    expect(notice?.statutoryOn).toBe("2026-09-13");
    expect(notice?.dueOn).toBe("2026-09-11");
    expect(dueOf(r, "Mass. Gen. Laws ch. 149, § 29, par. 2(a)")).toBe("2027-07-09");
    expect(checked("MA", "first").steps.map((s) => s.who)).toEqual(["all"]);
  });

  it("Michigan and Nevada: a 30-day start notice and a 90-day claim notice for a sub's sub", () => {
    const mi = checked("MI", "second");
    expect(mi.steps[0]?.dueOn).toBeNull();
    expect(mi.steps[0]?.waitsFor).toMatch(/first furnished/);
    expect(dueOf(mi, "MCL 129.207(b)")).toBe("2026-10-08");
    // The suit runs from final payment to the prime, which PayApps does not know.
    const suit = mi.steps.find((s) => s.citation === "MCL 129.209");
    expect(suit?.dueOn).toBeNull();
    expect(suit?.waitsFor).toMatch(/final payment/);
    const nv = checked("NV", "second");
    expect(dueOf(nv, "NRS 339.035(2)(b)")).toBe("2026-10-08");
    expect(dueOf(nv, "NRS 339.055(2)")).toBe("2027-07-09");
    expect(checked("NV", "first").steps.map((s) => s.citation)).toEqual(["NRS 339.055(2)"]);
  });

  it("Idaho and Maryland: a 90-day notice for a sub's sub; Maryland's suit runs from acceptance", () => {
    const id = checked("ID", "second");
    expect(dueOf(id, "Idaho Code § 54-1927")).toBe("2026-10-08");
    // One year from 10 July 2026 is Saturday 10 July 2027: the Friday before.
    expect(dueOf(id, "Idaho Code § 54-1927 (limitation)")).toBe("2027-07-09");
    expect(checked("ID", "first").steps.map((s) => s.who)).toEqual(["all"]);
    const md = checked("MD", "second", ACCEPTED);
    expect(dueOf(md, "Md. Code, State Fin. & Proc. § 17-108(b)")).toBe("2026-10-08");
    // One year after Monday 14 December 2026 is Tuesday 14 December 2027.
    expect(dueOf(md, "Md. Code, State Fin. & Proc. § 17-109(b)")).toBe("2027-12-14");
    const noAcceptance = checked("MD", "first").steps;
    expect(noAcceptance.map((s) => s.citation)).toEqual([
      "Md. Code, State Fin. & Proc. § 17-109(b)",
    ]);
    expect(noAcceptance[0]?.dueOn).toBeNull();
    expect(noAcceptance[0]?.waitsFor).toMatch(/accepted/);
  });

  it("Louisiana: the sworn statement and a sub's sub's notice within 45 days of the recorded acceptance, suit within a year", () => {
    const la = checked("LA", "second", ACCEPTED);
    expect(la.steps.map((s) => [s.who, s.citation, s.dueOn])).toEqual([
      // Acceptance recorded Monday 14 December 2026 + 45 days = Thursday 28 January 2027.
      ["all", "La. R.S. 38:2242(B)", "2027-01-28"],
      ["not-prime", "La. R.S. 38:2247(A)", "2027-01-28"],
      // One year from the registry of acceptance: Tuesday 14 December 2027.
      ["all", "La. R.S. 38:2247(A)", "2027-12-14"],
    ]);
    expect(checked("LA", "first", ACCEPTED).steps.map((s) => s.who)).toEqual(["all", "all"]);
    // Nothing counts from the last day: without the recorded acceptance nothing is dated.
    const noAcceptance = checked("LA", "second");
    expect(noAcceptance.dated).toEqual([]);
    for (const s of noAcceptance.steps) expect(s.waitsFor).toMatch(/accepted/);
    expect(la.notes.join(" ")).toMatch(/recorder of mortgages/);
  });

  it("Maine: a 90-day notice for a sub's sub, one year to sue for everyone", () => {
    const me = checked("ME", "second");
    expect(me.steps.map((s) => [s.who, s.dueOn])).toEqual([
      // 10 July + 90 days = Thursday 8 October 2026.
      ["not-prime", "2026-10-08"],
      // Saturday 10 July 2027: the Friday before.
      ["all", "2027-07-09"],
    ]);
    expect(checked("ME", "first").steps.map((s) => s.act)).toEqual([
      "Bring suit on the payment bond",
    ]);
  });

  it("Iowa: the claim is filed with the public body within 30 days of acceptance, the action by day 60", () => {
    const ia = checked("IA", "second", ACCEPTED);
    expect(ia.steps[0]?.waitsFor).toMatch(/first day/);
    // Monday 14 December 2026 + 30 days = Wednesday 13 January 2027; + 60 = Friday 12 February.
    expect(dueOf(ia, "Iowa Code § 573.10(1)")).toBe("2027-01-13");
    expect(dueOf(ia, "Iowa Code § 573.16(1)")).toBe("2027-02-12");
    expect(ia.dated.map((s) => s.citation)).toEqual([
      "Iowa Code § 573.10(1)",
      "Iowa Code § 573.16(1)",
    ]);
    expect(checked("IA", "first", ACCEPTED).steps).toHaveLength(2);
    expect(checked("IA", "first").dated).toEqual([]);
  });

  it("South Carolina: 90-day notice for a remote claimant, a year from the last day to sue", () => {
    const sc = checked("SC", "second");
    // 10 July + 90 days = Thursday 8 October 2026; a year on is Saturday 10 July 2027 -> Friday 9 July.
    expect(dueOf(sc, "S.C. Code § 11-35-3030(2)(c)")).toBe("2026-10-08");
    expect(dueOf(sc, "S.C. Code § 11-35-3030(2)(d)")).toBe("2027-07-09");
    expect(checked("SC", "first").steps.map((s) => s.citation)).toEqual([
      "S.C. Code § 11-35-3030(2)(d)",
    ]);
  });

  it("North Dakota: 90-day notice from the last day; the suit counts from acceptance", () => {
    const nd = checked("ND", "second", ACCEPTED);
    expect(dueOf(nd, "N.D. Cent. Code § 48-01.2-11")).toBe("2026-10-08");
    // 14 December 2026 + one year = Tuesday 14 December 2027.
    expect(dueOf(nd, "N.D. Cent. Code § 48-01.2-12")).toBe("2027-12-14");
    const waiting = checked("ND", "first");
    expect(waiting.steps.map((s) => s.citation)).toEqual(["N.D. Cent. Code § 48-01.2-12"]);
    expect(waiting.dated).toEqual([]);
    expect(waiting.steps[0]?.waitsFor).toMatch(/accepted/);
  });

  it("Montana: everyone files with the public body within 90 days of acceptance; a sub's supplier also notifies at first delivery", () => {
    const mt = checked("MT", "second", ACCEPTED);
    // 14 December 2026 + 90 days = Sunday 14 March 2027 -> Friday 12 March.
    const filed = mt.steps.find((s) => s.citation === "Mont. Code Ann. § 18-2-204");
    expect(filed?.statutoryOn).toBe("2027-03-14");
    expect(filed?.dueOn).toBe("2027-03-12");
    const first = mt.steps.find((s) => s.citation === "Mont. Code Ann. § 18-2-206");
    expect(first?.dueOn).toBeNull();
    expect(first?.waitsFor).toMatch(/first furnished/);
    expect(checked("MT", "first", ACCEPTED).steps.map((s) => s.citation)).toEqual([
      "Mont. Code Ann. § 18-2-204",
    ]);
    expect(mt.notes.join(" ")).toMatch(/no suit limit of its own/);
  });

  it("South Dakota: no notice, and the suit waits on final settlement, so nothing is dated", () => {
    const sd = checked("SD", "second", ACCEPTED);
    expect(sd.steps.map((s) => s.citation)).toEqual(["S.D. Codified Laws § 5-21-6"]);
    expect(sd.dated).toEqual([]);
    expect(sd.steps[0]?.waitsFor).toMatch(/final settlement/);
  });

  it("Oklahoma: 90-day notice to the contractor and surety from any tier below; one year to claim or sue, two once a claim is filed", () => {
    const ok = checked("OK", "second");
    // 10 July + 90 days = Thursday 8 October 2026; one year on, Saturday 10 July 2027 moves back
    // to Friday 9 July; two years on, Monday 10 July 2028.
    expect(dueOf(ok, "61 O.S. § 2(B)(1)")).toBe("2026-10-08");
    const year = ok.steps.find((s) => s.citation === "61 O.S. § 2(A)");
    expect(year?.statutoryOn).toBe("2027-07-10");
    expect(year?.dueOn).toBe("2027-07-09");
    expect(dueOf(ok, "61 O.S. § 2(A), claim filed")).toBe("2028-07-10");
    expect(ok.dated.map((s) => s.citation)).toEqual([
      "61 O.S. § 2(B)(1)",
      "61 O.S. § 2(A)",
      "61 O.S. § 2(A), claim filed",
    ]);
    // A first-tier sub gives no notice.
    expect(checked("OK", "first").steps.map((s) => s.citation)).toEqual([
      "61 O.S. § 2(A)",
      "61 O.S. § 2(A), claim filed",
    ]);
    // "Regardless of tier": a remote claimant is told the bond reaches it, not that it may not.
    const remote = checked("OK", "remote");
    expect(remote.notes[0]).toMatch(/regardless of tier/);
    expect(remote.notes.join(" ")).not.toMatch(/further down the chain/);
    expect(remote.steps.map((s) => s.citation)[0]).toBe("61 O.S. § 2(B)(1)");
  });

  it("District of Columbia: 90-day registered-mail notice for a sub's sub, one year to sue in the District's name", () => {
    const dc = checked("DC", "second");
    // 10 July + 90 days = Thursday 8 October 2026; one year on, Saturday 10 July 2027 -> Friday 9 July.
    expect(dueOf(dc, "D.C. Code § 2-201.02(a)")).toBe("2026-10-08");
    expect(dueOf(dc, "D.C. Code § 2-201.02(b)")).toBe("2027-07-09");
    expect(checked("DC", "first").steps.map((s) => s.citation)).toEqual([
      "D.C. Code § 2-201.02(b)",
    ]);
    expect(dc.notes.join(" ")).toMatch(/over \$25,000/);
    // The usual caution for a claimant further down the chain still applies here.
    expect(checked("DC", "remote").notes[0]).toMatch(/further down the chain/);
  });

  it("Kentucky: a lien on public funds, the statement 60 days after the month of the last day; the suit waits on the filing day", () => {
    const ky = checked("KY", "second");
    // Last day 10 July 2026: the month ends 31 July, + 60 days = Tuesday 29 September 2026.
    expect(dueOf(ky, "KRS 376.230")).toBe("2026-09-29");
    expect(ky.dated.map((s) => s.citation)).toEqual(["KRS 376.230"]);
    // The delivery and the suit count from the filing, which PayApps does not know.
    expect(ky.steps.map((s) => [s.citation, s.waitsFor])).toEqual([
      ["KRS 376.230", null],
      ["KRS 376.240", "the day you file the lien statement with the county clerk"],
      ["KRS 376.260(1)", "the day you file the lien statement with the county clerk"],
    ]);
    // Everyone files, a first-tier sub included.
    expect(checked("KY", "first").steps).toHaveLength(3);
    // A last day in March: 31 March + 60 = Saturday 30 May 2026, so act by Friday 29 May.
    const march = stateBondClaim("KY", {
      tier: "first",
      lastFurnishedOn: "2026-03-02",
      acceptedOn: null,
    });
    if (march?.kind !== "checked") throw new Error("expected KY");
    expect(march.steps[0]?.statutoryOn).toBe("2026-05-30");
    expect(march.steps[0]?.dueOn).toBe("2026-05-29");
    expect(STATE_BOND_RULES.KY?.remedy).toBe("lien on public funds");
    expect(ky.notes.join(" ")).toMatch(/45A\.190/);
    // The reminder names the lien, not a bond, and does not say public work cannot be liened.
    const t =
      stateBondText(
        ky,
        { outstandingCents: 1_000_000, retainageHeldCents: 0 },
        "2026-09-20",
        "second",
      ) ?? "";
    expect(t).toMatch(/^Kentucky lien on public funds in 9 days: File a lien statement/);
    expect(t).not.toMatch(/no lien on public work/);
    expect(t).toMatch(/§ 376\.210\(3\)/);
    const passed =
      stateBondText(
        ky,
        { outstandingCents: 1_000_000, retainageHeldCents: 0 },
        "2026-10-05",
        "second",
      ) ?? "";
    expect(passed).toMatch(/^Kentucky lien on public funds step passed on 2026-09-29/);
    expect(passed).toContain("what is left on the lien.");
    // Red team 2026-12-01: `retainageHeldCents > 0` -> `> 1` escaped; a single held cent is retainage.
    const cent =
      stateBondText(ky, { outstandingCents: 0, retainageHeldCents: 1 }, "2026-09-20", "second") ??
      "";
    expect(cent).toContain("$0.01 of retainage is still held on this job");
  });

  it("Kentucky: the filing day entered ends the filing step and dates the six-month suit", () => {
    // Filed 31 August 2026: six months is 28 February 2027 (no 31st), a Sunday, so act by Friday 26 February.
    const ky = stateBondClaim("KY", {
      tier: "second",
      lastFurnishedOn: "2026-07-10",
      acceptedOn: null,
      lienFiledOn: "2026-08-31",
    });
    if (ky?.kind !== "checked") throw new Error("expected KY");
    const [file, deliver, suit] = ky.steps;
    expect(file?.dueOn).toBeNull();
    expect(file?.waitsFor).toBeNull();
    expect(file?.rule).toBe("filed on 2026-08-31");
    expect(deliver?.dueOn).toBeNull();
    expect(deliver?.waitsFor).toBeNull();
    expect(deliver?.rule).toMatch(/^now: the statement was filed on 2026-08-31/);
    expect(suit?.statutoryOn).toBe("2027-02-28");
    expect(suit?.dueOn).toBe("2027-02-26");
    expect(suit?.rule).toMatch(/filing the statement on 2026-08-31/);
    expect(ky.dated.map((x) => x.citation)).toEqual(["KRS 376.260(1)"]);
    // The reminder moves on from the filing to the suit.
    const t =
      stateBondText(
        ky,
        { outstandingCents: 500_000, retainageHeldCents: 0 },
        "2027-01-20",
        "second",
      ) ?? "";
    expect(t).toMatch(
      /^Kentucky lien on public funds in 37 days: Bring suit to enforce the lien .* by 2027-02-26/,
    );
    // A plain mid-month filing: 10 September 2026 + six months = Wednesday 10 March 2027.
    const sept = stateBondClaim("KY", {
      tier: "first",
      lastFurnishedOn: "2026-07-10",
      acceptedOn: null,
      lienFiledOn: "2026-09-10",
    });
    if (sept?.kind !== "checked") throw new Error("expected KY");
    expect(sept.steps[2]?.dueOn).toBe("2027-03-10");
    // Only Kentucky reads the filing day.
    const tx = stateBondClaim("TX", {
      tier: "second",
      lastFurnishedOn: "2026-07-10",
      acceptedOn: null,
      lienFiledOn: "2026-08-31",
    });
    const txPlain = stateBondClaim("TX", {
      tier: "second",
      lastFurnishedOn: "2026-07-10",
      acceptedOn: null,
    });
    expect(tx).toEqual(txPlain);
  });

  it("Alaska: 90-day notice by registered mail for a sub's sub; the suit waits on final settlement", () => {
    const ak = checked("AK", "second", ACCEPTED);
    // 10 July + 90 days = Thursday 8 October 2026.
    expect(dueOf(ak, "AS 36.25.020(b)")).toBe("2026-10-08");
    const suit = ak.steps.find((s) => s.citation === "AS 36.25.020(c)");
    expect(suit?.dueOn).toBeNull();
    expect(suit?.waitsFor).toMatch(/final settlement/);
    expect(ak.dated.map((s) => s.citation)).toEqual(["AS 36.25.020(b)"]);
    // A first-tier sub gives no notice; a remote supplier counts as not in contract with the prime.
    expect(checked("AK", "first").steps.map((s) => s.citation)).toEqual(["AS 36.25.020(c)"]);
    expect(checked("AK", "remote").steps.map((s) => s.citation)).toEqual([
      "AS 36.25.020(b)",
      "AS 36.25.020(c)",
    ]);
    expect(ak.notes.join(" ")).toMatch(/one-half of a contract up to \$1,000,000/);
  });

  it("New Mexico: 90-day notice by registered mail for a sub's sub; the suit waits on final settlement", () => {
    const nm = checked("NM", "second", ACCEPTED);
    // 10 July + 90 days = Thursday 8 October 2026.
    expect(dueOf(nm, "NMSA 1978, \u00a7 13-4-19(B)")).toBe("2026-10-08");
    const suit = nm.steps.find((s) => s.citation === "NMSA 1978, \u00a7 13-4-19(D)");
    // Acceptance entered or not, the statute counts from the public body's final settlement.
    expect(suit?.dueOn).toBeNull();
    expect(suit?.waitsFor).toMatch(/final settlement/);
    expect(nm.dated.map((s) => s.citation)).toEqual(["NMSA 1978, \u00a7 13-4-19(B)"]);
    expect(checked("NM", "first").steps.map((s) => s.citation)).toEqual([
      "NMSA 1978, \u00a7 13-4-19(D)",
    ]);
    expect(checked("NM", "remote").steps.map((s) => s.citation)).toEqual([
      "NMSA 1978, \u00a7 13-4-19(B)",
      "NMSA 1978, \u00a7 13-4-19(D)",
    ]);
    const notes = STATE_BOND_RULES.NM?.notes.join(" ") ?? "";
    expect(notes).toMatch(/\$25,000/);
    expect(notes).toMatch(/no less than 50%/);
    expect(notes).toMatch(/no judgment is entered within 30 days/);
    expect(STATE_BOND_RULES.NM?.url).toMatch(/^https:\/\/nmonesource\.com\//);
  });

  it("Wyoming: no notice from any tier; the suit counts from the posted final completion date", () => {
    for (const tier of ["first", "second", "remote", null] as const) {
      const wy = checked("WY", tier, ACCEPTED);
      expect(wy.steps.map((s) => s.citation)).toEqual(["W.S. 16-6-113, 16-6-115"]);
      expect(wy.dated).toEqual([]);
      expect(wy.steps[0]?.waitsFor).toMatch(/final completion/);
    }
    expect(checked("WY", "second").notes.join(" ")).toMatch(/forty-first day/);
  });

  it("Alabama: the surety's notice and the suit, which waits on final settlement, so nothing is dated", () => {
    for (const tier of ["first", "second", null] as const) {
      const al = checked("AL", tier, ACCEPTED);
      expect(al.steps.map((s) => s.citation)).toEqual(["Ala. Code § 39-1-1(b)"]);
      expect(al.dated).toEqual([]);
      expect(al.steps[0]?.who).toBe("all");
      expect(al.steps[0]?.rule).toMatch(/45 days after the notice to the surety/);
      expect(al.steps[0]?.waitsFor).toMatch(/final settlement/);
    }
    const notes = STATE_BOND_RULES.AL?.notes.join(" ") ?? "";
    expect(notes).toMatch(/no notice to the contractor/);
    expect(notes).toMatch(/30 days after that notice ends/);
    expect(notes).toMatch(/\$100,000/);
  });

  it("West Virginia: § 38-2-39 sets no notice and no suit date, so nothing is dated and the bond's terms are named", () => {
    for (const tier of ["first", "second", "remote", null] as const) {
      const wv = checked("WV", tier, ACCEPTED);
      expect(wv.steps.map((s) => s.citation)).toEqual(["W. Va. Code § 38-2-39"]);
      expect(wv.dated).toEqual([]);
      expect(wv.steps[0]?.who).toBe("all");
      expect(wv.steps[0]?.statutoryOn).toBeNull();
      expect(wv.steps[0]?.waitsFor).toMatch(/bond's own claim terms/);
    }
    // Below a subcontractor the statute's own words replace the generic tier caution.
    const remote = checked("WV", "remote");
    expect(remote.notes[0]).toMatch(/"delivered to him"/);
    expect(remote.notes.join(" ")).not.toMatch(/how the state reads "subcontractor"/);
    const notes = STATE_BOND_RULES.WV?.notes.join(" ") ?? "";
    expect(notes).toMatch(/sets no notice to the contractor or the surety and no deadline/);
    expect(notes).toMatch(/PayApps suggests \(the statute does not say this\)/);
    expect(notes).toMatch(/clerk of the county court/);
    expect(notes).toMatch(/no mechanics' lien on a public building/);
    expect(notes).toMatch(/§ 5-22-1\(e\)/);
  });

  it("Connecticut: everyone serves the surety (copy to the principal) within 180 days; one year to sue", () => {
    for (const tier of ["first", "second", "remote", null] as const) {
      const ct = checked("CT", tier);
      // 10 July + 180 days = Wednesday 6 January 2027. One year on, 10 July 2027, is a Saturday, so
      // Friday 9 July 2027.
      expect(ct.steps.map((s) => s.citation)).toEqual([
        "C.G.S. § 49-42(a)(1)",
        "C.G.S. § 49-42(b)",
      ]);
      expect(dueOf(ct, "C.G.S. § 49-42(a)(1)")).toBe("2027-01-06");
      expect(ct.steps[0]?.statutoryOn).toBe("2027-01-06");
      expect(dueOf(ct, "C.G.S. § 49-42(b)")).toBe("2027-07-09");
      expect(ct.steps[1]?.statutoryOn).toBe("2027-07-10");
      expect(ct.steps.every((s) => s.who === "all")).toBe(true);
    }
    const ct = checked("CT", "first");
    expect(ct.steps[0]?.act).toMatch(
      /on the surety, with a copy to the contractor named as principal/,
    );
    expect(ct.steps[0]?.rule).toMatch(/retainage: 180 days after its payment date/);
    expect(ct.steps[1]?.act).toMatch(/Superior Court/);
    const notes = STATE_BOND_RULES.CT?.notes.join(" ") ?? "";
    expect(notes).toMatch(/first-tier subs included/);
    expect(notes).toMatch(/unpaid 60 days after the payment date/);
    expect(notes).toMatch(/Within 90 days after the notice the surety must pay/);
    expect(notes).toMatch(/1% a month ten days after it is received/);
    expect(notes).toMatch(/\$100,000/);
    expect(notes).toMatch(/§ 49-41\(d\)/);
    expect(STATE_BOND_RULES.CT?.url).toMatch(/^https:\/\/www\.cga\.ct\.gov\//);
  });

  it("Hawaii: everyone notifies the contractor and surety within 90 days; one year to sue, from your own last day", () => {
    const hi = checked("HI", "first");
    // 10 July + 90 days = Thursday 8 October 2026. One year on, 10 July 2027, is a Saturday, so
    // Friday 9 July 2027 (the statute counts from the contract's last day, never earlier than yours).
    expect(hi.steps.map((s) => s.citation)).toEqual(["HRS § 103D-324(d)", "HRS § 103D-324(e)"]);
    expect(dueOf(hi, "HRS § 103D-324(d)")).toBe("2026-10-08");
    expect(dueOf(hi, "HRS § 103D-324(e)")).toBe("2027-07-09");
    expect(hi.steps.every((s) => s.who === "all")).toBe(true);
    expect(hi.steps[0]?.act).toMatch(/contractor and the surety/);
    const notes = STATE_BOND_RULES.HI?.notes.join(" ") ?? "";
    expect(notes).toMatch(/first-tier subs included/);
    expect(notes).toMatch(/\$25,000/);
    expect(notes).toMatch(/State is paid first/);
    expect(STATE_BOND_RULES.HI?.url).toMatch(/^https:\/\/data\.capitol\.hawaii\.gov\//);
  });

  it("Arkansas: a sub's sub notifies the contractor and surety within 90 days; the suit waits on final payment or the GC leaving", () => {
    const ar = checked("AR", "second");
    // 10 July + 90 days = Thursday 8 October 2026.
    expect(ar.steps.map((s) => s.citation)).toEqual([
      "Ark. Code Ann. § 18-44-508(d)",
      "Ark. Code Ann. § 18-44-508(b)",
    ]);
    expect(dueOf(ar, "Ark. Code Ann. § 18-44-508(d)")).toBe("2026-10-08");
    expect(ar.steps[0]?.act).toMatch(/contractor and its surety/);
    // One year from final payment or the prime stopping work: neither is a day PayApps knows.
    const suit = ar.steps[1];
    expect(suit?.dueOn).toBeNull();
    expect(suit?.waitsFor).toMatch(/final payment.*stops work, whichever comes first/);
    // A first-tier sub has no notice to give, only the suit.
    expect(checked("AR", "first").steps.map((s) => s.citation)).toEqual([
      "Ark. Code Ann. § 18-44-508(b)",
    ]);
    const notes = STATE_BOND_RULES.AR?.notes.join(" ") ?? "";
    expect(notes).toMatch(/over \$50,000/);
    expect(notes).toMatch(/third-party proof of delivery/);
    expect(notes).toMatch(/Act 986 of 2021/);
    expect(STATE_BOND_RULES.AR?.url).toMatch(/^https:\/\/arkleg\.state\.ar\.us\//);
  });

  it("Mississippi: a sub's sub notifies the contractor within 90 days; one year to sue, from your own last day", () => {
    const ms = checked("MS", "second");
    // 10 July + 90 days = Thursday 8 October 2026. One year on, 10 July 2027, is a Saturday, so
    // Friday 9 July 2027.
    expect(ms.steps.map((s) => s.citation)).toEqual([
      "Miss. Code Ann. § 31-5-51(3)",
      "Miss. Code Ann. § 31-5-53(b)",
    ]);
    expect(dueOf(ms, "Miss. Code Ann. § 31-5-51(3)")).toBe("2026-10-08");
    expect(dueOf(ms, "Miss. Code Ann. § 31-5-53(b)")).toBe("2027-07-09");
    expect(ms.steps[0]?.act).toMatch(/certified mail, return receipt requested/);
    // A first-tier sub has no notice to give, only the suit.
    expect(checked("MS", "first").steps.map((s) => s.citation)).toEqual([
      "Miss. Code Ann. § 31-5-53(b)",
    ]);
    // Below a sub's sub, the statute's own list of protected persons stops.
    expect(checked("MS", "remote").notes.join(" ")).toMatch(
      /Sub-subcontractors and material suppliers of those subcontractors/,
    );
    const notes = STATE_BOND_RULES.MS?.notes.join(" ") ?? "";
    expect(notes).toMatch(/unpaid 90 days after your last day/);
    expect(notes).toMatch(/and not later/);
    expect(STATE_BOND_RULES.MS?.url).toMatch(/^https:\/\/billstatus\.ls\.state\.ms\.us\//);
  });

  it("Rhode Island: 90-day notice for a sub's sub, two years to sue", () => {
    const ri = checked("RI", "second");
    // 10 July + 90 days = Thursday 8 October 2026; two years on, Monday 10 July 2028.
    expect(dueOf(ri, "R.I. Gen. Laws § 37-12-2")).toBe("2026-10-08");
    expect(dueOf(ri, "R.I. Gen. Laws § 37-12-5")).toBe("2028-07-10");
    expect(checked("RI", "first").steps.map((s) => s.citation)).toEqual([
      "R.I. Gen. Laws § 37-12-5",
    ]);
  });

  it("Nebraska: notice within four calendar months; the suit waits on final settlement", () => {
    const ne = checked("NE", "second", ACCEPTED);
    // 10 July + four months = Tuesday 10 November 2026.
    expect(dueOf(ne, "Neb. Rev. Stat. § 52-118.01")).toBe("2026-11-10");
    const suit = ne.steps.find((s) => s.citation === "Neb. Rev. Stat. § 52-118.02");
    expect(suit?.dueOn).toBeNull();
    expect(suit?.waitsFor).toMatch(/final settlement/);
    expect(ne.dated.map((s) => s.citation)).toEqual(["Neb. Rev. Stat. § 52-118.01"]);
    // A last day of 31 October: four months on is 28 February, the month's last day.
    const end = stateBondClaim("NE", {
      tier: "second",
      lastFurnishedOn: "2026-10-31",
      acceptedOn: null,
    });
    if (end?.kind !== "checked") throw new Error("expected NE");
    expect(end.steps[0]?.statutoryOn).toBe("2027-02-28");
    expect(end.steps[0]?.dueOn).toBe("2027-02-26");
  });

  it("Kansas and Delaware: no notice, and the suit limit counts from the prime's day, so none is dated", () => {
    const ks = checked("KS", "second", ACCEPTED);
    expect(ks.steps.map((s) => s.citation)).toEqual(["K.S.A. 60-1111(b)"]);
    expect(ks.dated).toEqual([]);
    expect(ks.steps[0]?.waitsFor).toMatch(/completed/);
    const de = checked("DE", "second", ACCEPTED);
    expect(de.steps.map((s) => s.citation)).toEqual(["29 Del. C. § 6962(d)(9)d"]);
    expect(de.dated).toEqual([]);
    expect(de.notes.join(" ")).toMatch(/within a year of your own last day/);
  });

  it("California: preliminary notice for a sub's sub; the stop payment notice and both suits count from acceptance at the earliest", () => {
    const ca = checked("CA", "second", ACCEPTED);
    expect(ca.rule.law).toBe("Cal. Civ. Code §§ 9100-9566");
    expect(ca.steps.map((s) => s.citation)).toEqual([
      "Cal. Civ. Code §§ 9300, 9304",
      "Cal. Civ. Code § 9356",
      "Cal. Civ. Code § 9560(b), (c)",
      "Cal. Civ. Code § 9502(a), (b)",
      "Cal. Civ. Code § 9558",
    ]);
    expect(ca.steps[0]?.waitsFor).toMatch(/first furnished/);
    // § 9560(b): a claimant who missed the preliminary notice has 15 days after the recording:
    // Monday 14 December + 15 = Tuesday 29 December.
    expect(dueOf(ca, "Cal. Civ. Code § 9560(b), (c)")).toBe("2026-12-29");
    // Monday 14 December 2026 + 30 days = Wednesday 13 January 2027 (§ 9356(a), a notice of completion
    // recorded on the day of acceptance); + 90 more = Tuesday 13 April (§ 9502(b)); six months after the
    // period = Tuesday 13 July (§ 9558).
    expect(dueOf(ca, "Cal. Civ. Code § 9356")).toBe("2027-01-13");
    expect(dueOf(ca, "Cal. Civ. Code § 9502(a), (b)")).toBe("2027-04-13");
    expect(dueOf(ca, "Cal. Civ. Code § 9558")).toBe("2027-07-13");
    expect(ca.dated.map((s) => s.citation)).toEqual([
      "Cal. Civ. Code § 9560(b), (c)",
      "Cal. Civ. Code § 9356",
      "Cal. Civ. Code § 9502(a), (b)",
      "Cal. Civ. Code § 9558",
    ]);
    // A first-tier sub (in contract with the direct contractor) gives no preliminary notice (§ 9300(b)(2)),
    // so it has no late notice to the surety either.
    const first = checked("CA", "first", ACCEPTED).steps.map((s) => s.citation);
    expect(first).not.toContain("Cal. Civ. Code §§ 9300, 9304");
    expect(first).not.toContain("Cal. Civ. Code § 9560(b), (c)");
    // Accepted Friday 11 December: day 30 is Sunday 10 January, moved back to Friday the 8th; the suits
    // count from the statute's own day, Saturday 10 April and Saturday 10 July, each moved to the Friday.
    const fri = checked("CA", "second", "2026-12-11");
    expect(dueOf(fri, "Cal. Civ. Code § 9356")).toBe("2027-01-08");
    expect(fri.steps[1]?.statutoryOn).toBe("2027-01-10");
    expect(dueOf(fri, "Cal. Civ. Code § 9502(a), (b)")).toBe("2027-04-09");
    expect(dueOf(fri, "Cal. Civ. Code § 9558")).toBe("2027-07-09");
    // Day 15 is Saturday 26 December; Friday the 25th is Christmas, so Thursday the 24th.
    expect(dueOf(fri, "Cal. Civ. Code § 9560(b), (c)")).toBe("2026-12-24");
    // With no acceptance entered, nothing is dated, and the notes say how the earliest date is chosen.
    const open = checked("CA", null);
    expect(open.dated).toEqual([]);
    expect(open.steps[4]?.waitsFor).toMatch(/stop payment notice period/);
    expect(open.notes.join(" ")).toMatch(/earliest the deadlines can fall/);
  });

  it("California: marked none recorded, the 90- and 75-day periods apply once § 9204(a)'s 15 days pass", () => {
    const at = (today: string | null, extra: { recorded?: string; state?: string } = {}) => {
      const r = stateBondClaim(extra.state ?? "CA", {
        tier: "second",
        lastFurnishedOn: LAST,
        acceptedOn: ACCEPTED,
        completionRecordedOn: extra.recorded ?? null,
        noNoticeRecorded: true,
        today,
      });
      if (r?.kind !== "checked") throw new Error("expected checked");
      return r;
    };
    // Accepted Monday 14 December 2026; a notice may be recorded through Tuesday 29 December
    // (§ 9204(a)). On Tuesday 5 January 2027 none was: the stop payment notice runs 90 days from
    // completion, Sunday 14 March, so Friday 12 March (§ 9356(b)); the late notice to the surety 75
    // days, Saturday 27 February, so Friday the 26th (§ 9560(b)); the stop payment notice suit 90
    // days after the period, Saturday 12 June, so Friday the 11th (§ 9502(b)); the bond suit six
    // months after it, Tuesday 14 September (§ 9558).
    const late = at("2027-01-05");
    expect(dueOf(late, "Cal. Civ. Code § 9356")).toBe("2027-03-12");
    expect(late.steps.find((s) => s.citation === "Cal. Civ. Code § 9356")?.statutoryOn).toBe(
      "2027-03-14",
    );
    expect(dueOf(late, "Cal. Civ. Code § 9560(b), (c)")).toBe("2027-02-26");
    expect(dueOf(late, "Cal. Civ. Code § 9502(a), (b)")).toBe("2027-06-11");
    expect(dueOf(late, "Cal. Civ. Code § 9558")).toBe("2027-09-14");
    expect(late.steps.find((s) => s.citation === "Cal. Civ. Code § 9356")?.rule).toMatch(
      /90 days after completion .*§ 9356\(b\)/,
    );
    expect(late.notes[0]).toMatch(/ended 2026-12-29 \(§ 9204\(a\)\)/);
    // Through the fifteenth day itself one may still be recorded, so the earlier dates stand.
    for (const today of ["2026-12-20", "2026-12-29"]) {
      const open = at(today);
      expect(dueOf(open, "Cal. Civ. Code § 9356")).toBe("2027-01-13");
      expect(dueOf(open, "Cal. Civ. Code § 9560(b), (c)")).toBe("2026-12-29");
      expect(open.notes[0]).toMatch(/may still record one through 2026-12-29/);
    }
    // Without today the mark moves no date.
    expect(dueOf(at(null), "Cal. Civ. Code § 9356")).toBe("2027-01-13");
    // A recording date entered wins over the mark, which then adds no note.
    const rec = at("2027-01-05", { recorded: "2026-12-28" });
    expect(dueOf(rec, "Cal. Civ. Code § 9356")).toBe("2027-01-27");
    expect(rec.notes.join(" ")).not.toMatch(/You marked/);
    // With no acceptance entered nothing is dated and the mark adds nothing.
    const none = stateBondClaim("CA", {
      tier: "second",
      lastFurnishedOn: LAST,
      acceptedOn: null,
      noNoticeRecorded: true,
      today: "2027-01-05",
    });
    expect(none?.kind === "checked" && none.dated).toEqual([]);
    // Other states ignore the mark.
    const tx = (mark: boolean) =>
      stateBondClaim("TX", {
        tier: "second",
        lastFurnishedOn: LAST,
        acceptedOn: ACCEPTED,
        noNoticeRecorded: mark,
        today: "2027-01-05",
      });
    expect(tx(true)).toEqual(tx(false));
  });

  it("California: a recorded notice of completion moves every date to count from the recording", () => {
    const at = (recorded: string | null, state = "CA") => {
      const r = stateBondClaim(state, {
        tier: "second",
        lastFurnishedOn: LAST,
        acceptedOn: ACCEPTED,
        completionRecordedOn: recorded,
      });
      if (r?.kind !== "checked") throw new Error("expected checked");
      return r;
    };
    // Recorded Monday 28 December, two weeks after acceptance (§ 9204 allows 15 days): the late
    // notice to the surety is due Tuesday 12 January (§ 9560(b)), the stop payment notice Wednesday
    // 27 January (§ 9356(a)), its suit 90 days later on Tuesday 27 April (§ 9502(b)) and the bond
    // suit six months after the period on Tuesday 27 July (§ 9558).
    const rec = at("2026-12-28");
    expect(dueOf(rec, "Cal. Civ. Code § 9560(b), (c)")).toBe("2027-01-12");
    expect(dueOf(rec, "Cal. Civ. Code § 9356")).toBe("2027-01-27");
    expect(dueOf(rec, "Cal. Civ. Code § 9502(a), (b)")).toBe("2027-04-27");
    expect(dueOf(rec, "Cal. Civ. Code § 9558")).toBe("2027-07-27");
    expect(rec.steps.find((s) => s.citation === "Cal. Civ. Code § 9356")?.rule).toMatch(
      /notice of completion was recorded/,
    );
    expect(rec.steps.find((s) => s.citation === "Cal. Civ. Code § 9558")?.waitsFor).toBeNull();
    // A notice of cessation can be recorded before acceptance; the dates follow the recording.
    expect(dueOf(at("2026-11-30"), "Cal. Civ. Code § 9356")).toBe("2026-12-30");
    // With no acceptance entered, the recording alone dates every step.
    const only = stateBondClaim("CA", {
      tier: "second",
      lastFurnishedOn: LAST,
      acceptedOn: null,
      completionRecordedOn: "2026-12-28",
    });
    expect(only?.kind === "checked" && only.dated.length).toBe(4);
    // No recording: unchanged, counted from acceptance.
    expect(dueOf(at(null), "Cal. Civ. Code § 9356")).toBe("2027-01-13");
    // Other states ignore the field: Texas dates the same with or without it.
    const tx = (rec: string | null) =>
      stateBondClaim("TX", {
        tier: "second",
        lastFurnishedOn: LAST,
        acceptedOn: ACCEPTED,
        completionRecordedOn: rec,
      });
    expect(tx("2026-12-28")).toEqual(tx(null));
  });

  it("Colorado: both steps wait on the published final settlement date, so none is dated", () => {
    const co = checked("CO", "first", ACCEPTED);
    expect(co.steps.map((s) => s.citation)).toEqual([
      "C.R.S. § 38-26-107(1)",
      "C.R.S. § 38-26-107(2), (3)",
    ]);
    expect(co.dated).toEqual([]);
    for (const s of co.steps) expect(s.waitsFor).toMatch(/final settlement/);
    expect(co.notes.join(" ")).toMatch(/six months after the completion/);
  });

  it("Missouri: only a remote supplier gives notice, and the section states no suit limit", () => {
    expect(dueOf(checked("MO", "second"), "Mo. Rev. Stat. § 107.170.2")).toBe("2026-10-08");
    expect(checked("MO", "first").steps).toEqual([]);
    expect(checked("MO", "first").notes.join(" ")).toMatch(/no suit deadline/);
  });

  it("Utah: everyone files a preliminary notice with the registry; suit within a year of the last day", () => {
    const ut = checked("UT", "first");
    expect(ut.steps.map((s) => s.citation)).toEqual([
      "Utah Code § 38-1b-202(1)",
      "Utah Code § 63G-6a-1103(4)(c)",
    ]);
    expect(ut.steps[0]?.dueOn).toBeNull();
    expect(ut.steps[0]?.waitsFor).toMatch(/started work/);
    expect(dueOf(ut, "Utah Code § 63G-6a-1103(4)(c)")).toBe("2027-07-09");
    expect(ut.dated.map((s) => s.citation)).toEqual(["Utah Code § 63G-6a-1103(4)(c)"]);
  });

  it("Minnesota and Oregon: everyone gives the notice, first-tier subs included", () => {
    const mn = checked("MN", "first");
    // 120 days = Saturday 7 November -> Friday 6 November.
    expect(dueOf(mn, "Minn. Stat. § 574.31, subd. 2(a)")).toBe("2026-11-06");
    expect(dueOf(mn, "Minn. Stat. § 574.31, subd. 2(c)")).toBe("2027-07-09");
    const or = checked("OR", "first");
    // 10 July + 180 days = Wednesday 6 January 2027; the suit two years on, Monday 10 July 2028.
    expect(dueOf(or, "ORS 279C.600(1)(b), 279C.605(1)")).toBe("2027-01-06");
    expect(dueOf(or, "ORS 279C.610(3)")).toBe("2028-07-10");
    expect(or.dated[0]?.citation).toBe("ORS 279C.600(1)(b), 279C.605(1)");
  });

  it("Ohio and Washington count from acceptance", () => {
    const oh = checked("OH", "first", ACCEPTED);
    expect(dueOf(oh, "Ohio Rev. Code § 153.56(A)")).toBe("2027-03-12");
    expect(dueOf(oh, "Ohio Rev. Code § 153.56(B)")).toBe("2027-12-14");
    const wa = checked("WA", "first", ACCEPTED);
    expect(dueOf(wa, "RCW 39.08.030(1)")).toBe("2027-01-13");
    expect(checked("WA", "first").dated).toEqual([]);
  });

  it("asks who you contracted with when not said, and warns below the second tier", () => {
    expect(checked("VA", null).notes[0]).toMatch(/Who did you contract with/);
    expect(checked("VA", null).steps).toHaveLength(2);
    expect(checked("VA", "remote").notes[0]).toMatch(/further down the chain/);
  });

  it("names an unsupported state and returns nothing without a state", () => {
    expect(stateBondClaim("GA", { tier: null, lastFurnishedOn: LAST, acceptedOn: null })).toEqual({
      kind: "unsupported",
      state: "GA",
    });
    expect(stateBondClaim("", { tier: null, lastFurnishedOn: LAST, acceptedOn: null })).toBeNull();
  });
});

// The cash page's and weekly email's line (stateBondText, src/shared/lien-deadline.ts), 45 days ahead
// and 30 days after, as the Miller Act's. Virginia second tier: notice 2026-10-08, suit 2027-07-09.
describe("state bond claim reminder on the cash page", () => {
  const owed = { outstandingCents: 1_250_000, retainageHeldCents: 250_000 };
  const va = () => checked("VA", "second");

  it("names the next step within 45 days, with the money owed", () => {
    const t = stateBondText(va(), owed, "2026-09-20", "second") ?? "";
    expect(t).toBe(
      "Virginia payment bond claim in 18 days: Give the contractor written notice of your claim by 2026-10-08 (within 90 days from your last day of labor or material, Va. Code § 2.2-4341(B)), and $15,000.00 is still owed on this job (retainage included). There is no lien on public work, so the bond is the security: send it by a method with proof of delivery (certified mail, return receipt) and ask a construction attorney if payment is not certain.",
    );
    expect(stateBondText(va(), owed, "2026-10-08", "second")).toContain("claim today:");
    expect(stateBondText(va(), owed, "2026-10-07", "second")).toContain("claim tomorrow:");
  });

  it("stays quiet more than 45 days out, with nothing owed, and off the states read", () => {
    expect(stateBondText(va(), owed, "2026-08-23", "second")).toBeNull();
    expect(stateBondText(va(), owed, "2026-08-24", "second")).toContain("in 45 days");
    expect(
      stateBondText(va(), { outstandingCents: 0, retainageHeldCents: 0 }, "2026-09-20", "second"),
    ).toBeNull();
    const pa = stateBondClaim("GA", { tier: null, lastFurnishedOn: LAST, acceptedOn: null });
    expect(pa?.kind).toBe("unsupported");
    expect(stateBondText(pa, owed, "2026-09-20")).toBeNull();
    expect(stateBondText(null, owed, "2026-09-20")).toBeNull();
    // No dates entered: nothing dated, nothing said.
    const undated = stateBondClaim("VA", {
      tier: "second",
      lastFurnishedOn: null,
      acceptedOn: null,
    });
    expect(stateBondText(undated, owed, "2026-09-20", "second")).toBeNull();
  });

  it("a step passed in the last 30 days leads, with the suit still open", () => {
    const t = stateBondText(va(), owed, "2026-10-20", "second") ?? "";
    expect(t).toContain(
      "Virginia payment bond step passed on 2026-10-08: Give the contractor written notice",
    );
    expect(t).toContain(
      "The next step still open: bring suit on the payment bond by 2027-07-09 (within one year after your last day of labor or material, Va. Code § 2.2-4341(C)).",
    );
    expect(t).toContain("Ask a construction attorney what is left on the bond.");
    // Exactly 30 days after, the passed step still leads (red team 2026-11-30: `>= -30` → `> -30`
    // escaped the suite).
    expect(stateBondText(va(), owed, "2026-11-07", "second")).toContain(
      "step passed on 2026-10-08",
    );
    // 31 days after, and the suit still months away: quiet again.
    expect(stateBondText(va(), owed, "2026-11-08", "second")).toBeNull();
    // 45 days before the suit date, it comes back.
    expect(stateBondText(va(), owed, "2027-05-25", "second")).toContain(
      "claim in 45 days: Bring suit on the payment bond by 2027-07-09",
    );
  });

  it("says when a notice is only for a sub's sub, and when a weekend moved the date", () => {
    const unsure = stateBondClaim("VA", { tier: null, lastFurnishedOn: LAST, acceptedOn: null });
    expect(stateBondText(unsure, owed, "2026-09-20", null)).toContain(
      "Give the contractor written notice of your claim (needed if you contracted with a subcontractor rather than the prime) by 2026-10-08",
    );
    // New York: 120 days from 10 July is Saturday 7 November 2026.
    const ny = checked("NY", "second");
    expect(stateBondText(ny, owed, "2026-11-01", "second")).toContain(
      "by 2026-11-06 (within 120 days from your last day of labor or material, N.Y. State Fin. Law § 137(3); the statute's date, 2026-11-07, is a weekend, so PayApps shows the business day before)",
    );
  });

  it("a first-tier sub hears only of the suit", () => {
    const first = checked("VA", "first");
    expect(stateBondText(first, owed, "2026-09-20", "first")).toBeNull();
    expect(stateBondText(first, owed, "2027-06-30", "first")).toContain(
      "Bring suit on the payment bond",
    );
  });

  it("a remote tier reads the statute's own words where it names its claimants (AL, WY, MA)", () => {
    const al = checked("AL", "remote");
    expect(al.notes[0]).toContain("any person that has furnished labor, materials, or supplies");
    const wy = checked("WY", "remote");
    expect(wy.notes[0]).toContain("W.S. 16-6-112(a)(ii)");
    const ma = checked("MA", "remote");
    expect(ma.notes[0]).toContain("pursuant to a contract with the general contractor");
    expect(ma.notes[0]).toContain("may not reach you");
    // A state with no words of its own keeps the generic caution.
    expect(checked("VA", "remote").notes[0]).toContain('how the state reads "subcontractor"');
  });

  it("reads the excerpts added 2026-11-28 (AZ 20 days, FL retainage conditions, MA half bond, NJ range)", () => {
    const az = checked("AZ", "second");
    const pre = az.steps.find((s) => s.act.includes("preliminary twenty-day"));
    expect(pre?.citation).toContain("§ 33-992.01(C), (E)");
    expect(pre?.rule).toContain("within 20 days after you first furnish");
    expect(pre?.dueOn).toBeNull();
    expect(STATE_BOND_RULES.FL?.notes.join(" ")).toContain("120 days after one is (§ 255.05(10))");
    expect(STATE_BOND_RULES.MA?.notes.join(" ")).toContain(
      "at least one-half of the contract price",
    );
    expect(STATE_BOND_RULES.NJ?.law).toBe("N.J.S.A. 2A:44-143 to 2A:44-148");
  });

  it("keeps its copy of isCalendarDate in step with calendar-date.ts", () => {
    for (const d of [
      "2026-02-28",
      "2028-02-29",
      "2026-02-29",
      "2026-02-30",
      "2026-13-01",
      "2026-00-10",
      "0026-03-02",
      "1900-01-01",
      "1899-12-31",
      "2026-3-2",
      "garbage",
      "",
      null,
      20260302,
    ]) {
      expect(isCalendarDay(d), String(d)).toBe(isCalendarDate(d));
    }
  });

  it("reads a stored date that is not a calendar day as not entered (red team 2026-11-30)", () => {
    // The API checked only the shape before 2026-11-27, so an older row can hold 2026-13-01 or
    // 2026-02-30. The first threw a RangeError (taking the cash page down); the second rolled over to
    // 2 March and dated every step from a day the contractor never entered.
    for (const bad of ["2026-13-01", "2026-02-30", "garbage"]) {
      const r = stateBondClaim("VA", { tier: "second", lastFurnishedOn: bad, acceptedOn: bad });
      expect(r?.kind).toBe("checked");
      if (r?.kind === "checked") expect(r.dated).toEqual([]);
      const ky = stateBondClaim("KY", {
        tier: "second",
        lastFurnishedOn: LAST,
        acceptedOn: null,
        lienFiledOn: bad,
      });
      expect(ky).toEqual(checked("KY", "second"));
      const ca = stateBondClaim("CA", {
        tier: "second",
        lastFurnishedOn: LAST,
        acceptedOn: ACCEPTED,
        completionRecordedOn: bad,
        noNoticeRecorded: true,
        today: bad,
      });
      expect(ca?.kind).toBe("checked");
    }
  });

  it("names retainage alone only when nothing else is outstanding (red team 2026-11-30)", () => {
    const ky = checked("KY", "second");
    const text = (outstandingCents: number) =>
      stateBondText(ky, { outstandingCents, retainageHeldCents: 400_000 }, "2026-09-20", "second");
    expect(text(0)).toContain("$4,000.00 of retainage is still held");
    expect(text(1)).toContain("$4,000.01 is still owed on this job (retainage included)");
    // One cent of retainage still counts as retainage held, beside other money owed.
    expect(
      stateBondText(
        ky,
        { outstandingCents: 400_000, retainageHeldCents: 1 },
        "2026-09-20",
        "second",
      ),
    ).toContain("$4,000.01 is still owed on this job (retainage included)");
  });
});
