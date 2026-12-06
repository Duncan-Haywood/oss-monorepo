// Public jobs: what changes when the owner is a government body rather than a private one.
//
// 1. No lien. Public property cannot be liened, so a sub's security on a public job is the prime's
//    payment bond. On a federal job that bond is the Miller Act's (40 U.S.C. 3131-3134), whose two
//    dates PayApps counts here: the 90-day notice a second-tier claimant gives the prime, and the
//    one-year limit on the suit. They take the lien deadline's place on the job page, the cash page
//    and the weekly email. State and local jobs have each state's own bond law ("little Miller
//    Act"): there it shows no lien date, and lists the bond claim steps in the forty-three states
//    and the District of Columbia of STATE_BOND_RULES (stateBondClaim, at the end of this file) on
//    the job page. Kentucky is the exception: a lien on the funds the public body owes the
//    contractor (KRS 376.210), whose steps take the bond's place (`remedy`, `security`).
// 2. Retainage caps. Many states cap the retainage a public owner may hold. The job's rates are
//    checked against the cap in the 33 states the public guide lists.
//
// Sources. Miller Act rules ported from ventures/pay-app-guides/millerbond.mjs (40 U.S.C. 3131 and
// 3133 read on govinfo.gov and law.cornell.edu on 2026-11-25; J.W. Bateson Co. v. United States,
// 434 U.S. 586 (1978)). Retainage caps from the table in
// ventures/pay-app-guides/retainage-explained.html ("Retainage caps on public construction, 33
// states"), read on each legislature's own site on 2026-11-24, 2026-11-25, 2026-11-28 and 2026-12-02 (the
// 2026-11-28 and 2026-12-02 rows' text kept in ventures/pay-app-guides/sources/retainage-caps.txt); that page says which
// rows were re-read from the statute page itself. Statutes change and have exceptions not modeled
// here: every result carries its citation and link, and the panel says it is not legal advice.
//
// Day counting (as the public calculator): 90 calendar days starting the day after the last day,
// and a year as the same calendar date a year later (29 February to 28 February, the earlier
// date). A date on a weekend or an observed federal holiday moves back to the business day before,
// the same safe side the lien deadline takes. Pure functions, no I/O.

import { actByOnOrBefore } from "./federal-holidays";

// Small date helpers kept here (not imported from lien-deadline.ts, which imports this file).
const DAY_MS = 86_400_000;
const addDays = (iso: string, days: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
const businessDayOnOrBefore = (iso: string) => actByOnOrBefore(iso).on;
/**
 * calendar-date.ts's isCalendarDate, copied: this file's only import is the holidays, so the free
 * bond pages (ventures/pay-app-guides/bond-states.mjs) can bundle it as is. state-bond.test.ts
 * checks the two agree.
 */
export const isCalendarDay = (d: unknown): d is string => {
  if (typeof d !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(d) || d < "1900") return false;
  const t = Date.parse(`${d}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d;
};

export const PUBLIC_OWNERS = ["federal", "state_local"] as const;
export type PublicOwner = (typeof PUBLIC_OWNERS)[number];

/** Who the company contracted with, for the Miller Act (who must give the 90-day notice). */
export const MILLER_TIERS = ["first", "second", "remote"] as const;
export type MillerTier = (typeof MILLER_TIERS)[number];

export const MILLER_TIER_LABELS: Record<MillerTier, string> = {
  first: "Directly with the prime contractor",
  second: "With one of the prime's subcontractors",
  remote: "With a sub-subcontractor or further down",
};

export const MILLER_CITATION = "40 U.S.C. § 3133(b)";

/** Same calendar date a year later; 29 February becomes 28 February (the earlier date). */
export function addOneYear(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y + 1, m, 0)).getUTCDate();
  return new Date(Date.UTC(y + 1, m - 1, Math.min(d, last))).toISOString().slice(0, 10);
}

export interface MillerDates {
  /** Second tier (or tier not given): the 90-day notice to the prime, statute's date. Null for first tier. */
  noticeOn: string | null;
  /** The notice date, or the business day before it on a weekend or federal holiday. */
  noticeDueOn: string | null;
  /** The first day a suit may be filed: day 91 (§ 3133(b)(1)). */
  suitFromOn: string;
  /** The one-year limit on the suit (§ 3133(b)(4)), statute's date. */
  suitByOn: string;
  /** The suit limit, or the business day before it on a weekend or federal holiday. */
  suitDueOn: string;
}

/** The Miller Act dates counted from the last day of labor or material. */
export function millerDates(lastOn: string, tier: MillerTier | null): MillerDates {
  const noticeOn = tier === "first" ? null : addDays(lastOn, 90);
  const suitByOn = addOneYear(lastOn);
  return {
    noticeOn,
    noticeDueOn: noticeOn ? businessDayOnOrBefore(noticeOn) : null,
    suitFromOn: addDays(lastOn, 91),
    suitByOn,
    suitDueOn: businessDayOnOrBefore(suitByOn),
  };
}

/** Notes shown under the Miller Act date, by tier. */
export function millerNotes(tier: MillerTier | null, dates: MillerDates): string[] {
  const notes: string[] = [];
  if (tier === null) {
    notes.push(
      "Who did you contract with? The 90-day notice is needed only if you contracted with one of the prime's subcontractors; PayApps shows it until you say, since sending it never hurts.",
    );
  }
  if (dates.noticeOn) {
    notes.push(
      "The notice goes to the prime contractor in writing, by a method with third-party verification of delivery (certified mail with a return receipt, or a courier that records a signature), and states the amount claimed with substantial accuracy and who you furnished the labor or material to (§ 3133(b)(2)).",
    );
  }
  if (tier === "first") {
    notes.push(
      "You contracted with the prime, so the statute asks for no 90-day notice before a suit. A written demand to the prime and its surety is still the usual first step.",
    );
  }
  notes.push(
    `A suit on the bond may be filed from ${dates.suitFromOn} if you are still not paid in full, and must be brought by ${dates.suitDueOn}, one year after your last day (§ 3133(b)(1), (b)(4)), in the federal district court where the contract was performed.`,
    "Ask the contracting agency for a certified copy of the payment bond (§ 3133(a)): it names the surety, who pays the claim. Bonds are required on federal construction contracts above $150,000 (FAR 28.102-1).",
    "Punch-list, warranty and correction work usually does not move the last day later. Courts have not all counted the days alike: act well before either date.",
  );
  return notes;
}

// ---------------------------------------------------------------------------------------------
// Retainage caps on public work

export interface RetainageCap {
  name: string;
  citation: string;
  url: string;
  /** The cap in the statute's terms, as the guide's table words it. */
  cap: string;
  /** The highest rate the general rule allows, basis points. */
  capBps: number;
  /** A higher rate allowed only in a stated case (New York without bonds). */
  exceptionBps?: number;
  exception?: string;
  /** A lower rate that applies in a stated case (after 50% complete, a larger contract). */
  lowerBps?: number;
  lowerWhen?: string;
  /** The statute says the same limit applies to what the prime holds from its subcontractors. */
  flowsDown: boolean;
  notes: string;
}

export const RETAINAGE_CAPS: Record<string, RetainageCap> = {
  AL: {
    name: "Alabama",
    citation: "Ala. Code \u00a7 39-2-12(c)",
    url: "https://alison.legislature.state.al.us/code-of-alabama?section=39-2-12",
    cap: "5% of the work done and materials stored, and none withheld once the job is 50% complete",
    capBps: 500,
    lowerBps: 0,
    lowerWhen:
      "once the job is 50% complete: no further retainage is withheld, and what was held stays until final completion and acceptance",
    flowsDown: false,
    notes:
      "No retainage at all on Alabama Department of Transportation highway, bridge and road contracts. An escrow account or deposited securities may replace retainage where the contract allows (\u00a7 39-2-12(e)-(g)).",
  },
  AZ: {
    name: "Arizona",
    citation: "A.R.S. § 34-221",
    url: "https://www.azleg.gov/ars/34/00221.htm",
    cap: "10% of each progress estimate",
    capBps: 1000,
    lowerBps: 500,
    lowerWhen:
      "once the job is 50% complete, if progress is satisfactory (half the retained amount is payable on request, and later payments may be held at 5%)",
    flowsDown: false,
    notes: "State agency contracts: A.R.S. § 41-2576.",
  },
  CA: {
    name: "California",
    citation: "Cal. Pub. Cont. Code § 7201",
    url: "https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PCC&sectionNum=7201",
    cap: "5% of each payment, and 5% of the contract price in total",
    capBps: 500,
    flowsDown: true,
    notes:
      'A higher rate is allowed only if the project is first found "substantially complex" (at a public hearing for local agencies).',
  },
  CO: {
    name: "Colorado",
    citation: "C.R.S. \u00a7 24-91-103(1)(a)",
    url: "https://leg.colorado.gov/sites/default/files/images/olls/crs2024-title-24.pdf",
    cap: "5% (at least 95% of the value of completed work paid) on contracts over $150,000",
    capBps: 500,
    flowsDown: false,
    notes:
      "The statute covers a public entity's contracts over $150,000 for a highway, public building, public work or improvement; a smaller contract is not limited by it. The withheld percentage may be kept until the contract is completed and finally accepted, with final settlement within 60 days after that (\u00a7 24-91-103(1)(b)); the entity may release it earlier to a contractor or sub whose work is finally accepted, with the surety's written approval ((1)(c)).",
  },
  DE: {
    name: "Delaware",
    citation: "29 Del. C. \u00a7 6962(d)(5)",
    url: "https://delcode.delaware.gov/title29/c069/sc04/index.html",
    cap: "5% of the value of the work completed",
    capBps: 500,
    flowsDown: false,
    notes:
      "State agencies' large public works contracts. On completion the agency may release 60% of what it holds; the rest waits for the contract's reports, payment of the subs in trades listed on the bid form and final payment.",
  },
  FL: {
    name: "Florida",
    citation: "Fla. Stat. § 255.078",
    url: "https://www.leg.state.fl.us/Statutes/index.cfm?App_mode=Display_Statute&URL=0200-0299%2F0255%2FSections%2F0255.078.html",
    cap: "5% of each progress payment",
    capBps: 500,
    flowsDown: false,
    notes:
      "Retainage paid for sub or supplier work must be passed down promptly. Federally funded work can differ.",
  },
  IA: {
    name: "Iowa",
    citation: "Iowa Code \u00a7 573.12",
    url: "https://www.legis.iowa.gov/docs/code/573.12.pdf",
    cap: "3% of each monthly payment",
    capBps: 300,
    flowsDown: true,
    notes:
      "The prime may hold from a sub no more than the lesser of 3% and the subcontract's rate. Subs are paid within 7 days after the prime is paid for their work.",
  },
  ID: {
    name: "Idaho",
    citation: "Idaho Code \u00a7 54-1926(3)",
    url: "https://legislature.idaho.gov/statutesrules/idstat/Title54/T54CH19/SECT54-1926/",
    cap: "5% of the total amount payable",
    capBps: 500,
    flowsDown: true,
    notes:
      "Applies where the public body requires a performance or payment bond over 50% of the contract. The prime pays a sub's retainage within 30 days after the subcontract is complete.",
  },
  IL: {
    name: "Illinois",
    citation: "30 ILCS 550/1",
    url: "https://www.ilga.gov/Legislation/ILCS/Articles?ActID=541&ChapterID=7",
    cap: "10% before 50% complete, then reduced so no more than 5% is held",
    capBps: 1000,
    lowerBps: 500,
    lowerWhen: "once the job is 50% complete",
    flowsDown: false,
    notes:
      "IDOT is excluded. Private jobs: the Contractor Prompt Payment Act, 815 ILCS 603/20, sets the same 10%/5% pattern.",
  },
  KS: {
    name: "Kansas",
    citation: "K.S.A. 16-1904",
    url: "https://ksrevisor.org/statutes/chapters/ch16/016_019_0004.html",
    cap: "5%, or up to 10% where a higher rate is needed to ensure performance",
    capBps: 500,
    exceptionBps: 1000,
    exception:
      "only where the owner or contractor determines a higher rate is needed to ensure performance, or the work is behind schedule or poor (K.S.A. 16-1904(a), (b))",
    flowsDown: true,
    notes:
      "Roads, highways and bridges are outside the act (K.S.A. 16-1902), and its rights cannot be waived by contract (K.S.A. 16-1901). Remaining retainage on undisputed payments is released within 30 days after substantial completion.",
  },
  LA: {
    name: "Louisiana",
    citation: "La. R.S. 38:2248(A)",
    url: "https://legis.la.gov/legis/Law.aspx?d=94968",
    cap: "10% of the contract price on projects under $500,000; 5% at $500,000 or more",
    capBps: 1000,
    lowerBps: 500,
    lowerWhen: "on a project of $500,000 or more",
    flowsDown: false,
    notes:
      "Held until 45 days after the formal acceptance is recorded, or a notice of default. The public entity may withhold no more than the value of the punch list, and completed punch list items are paid when the 45-day lien period ends (\u00a7 38:2248(B)); these rules cannot be waived and do not apply to the Department of Transportation and Development.",
  },
  MA: {
    name: "Massachusetts",
    citation: "M.G.L. c. 30 § 39G",
    url: "https://malegislature.gov/Laws/GeneralLaws/PartI/TitleIII/Chapter30/Section39G",
    cap: "5% of each periodic payment",
    capBps: 500,
    lowerBps: 100,
    lowerWhen: "at substantial completion",
    flowsDown: false,
    notes:
      "Private jobs: Acts of 2014, chapter 276, caps retainage at 5% of each progress payment.",
  },
  MD: {
    name: "Maryland",
    citation: "Md. Code, State Fin. & Proc. \u00a7 13-225(b), (c)",
    url: "https://mgaleg.maryland.gov/mgawebsite/Laws/StatuteText?article=gsf&section=13-225&enactments=false",
    cap: "5% of the total amount, on a State construction contract with 100% payment and performance security",
    capBps: 500,
    flowsDown: true,
    notes:
      "State procurement contracts for construction. The prime may not hold a higher percentage from a sub than the State holds from it, nor a sub from its own subs (\u00a7 13-225(c), (d)), though either may withhold more for a sub's poor performance. Retainage may go in an interest-bearing escrow account (\u00a7 15-108). A county or city job may follow local law.",
  },
  ME: {
    name: "Maine",
    citation: "5 M.R.S. \u00a7 1746",
    url: "https://legislature.maine.gov/statutes/5/title5sec1746.html",
    cap: "5% of the money due, held until the State accepts the project",
    capBps: 500,
    flowsDown: false,
    notes:
      "State contracts for public improvements. The State may reduce the amount held once the contract is substantially complete, on request; securities deposited with the Treasurer of State can replace cash retainage.",
  },
  MI: {
    name: "Michigan",
    citation: "MCL 125.1563",
    url: "https://www.legislature.mi.gov/Laws/MCL?objectName=mcl-125-1563",
    cap: "10% until 50% complete, then no more",
    capBps: 1000,
    lowerBps: 0,
    lowerWhen:
      "on work after the job is 50% complete (up to 10% only if progress is unsatisfactory)",
    flowsDown: false,
    notes: "Retained funds go in an interest-bearing account.",
  },
  MN: {
    name: "Minnesota",
    citation: "Minn. Stat. § 15.72",
    url: "https://www.revisor.mn.gov/statutes/cite/15.72",
    cap: "5% of each progress payment",
    capBps: 500,
    flowsDown: false,
    notes:
      "If the agency reduces retainage, the contractor must reduce subs' retainage at the same rate, and must pay subs their retainage within 10 days of receiving it unless their work is disputed. All of it is released within 60 days of substantial completion.",
  },
  MO: {
    name: "Missouri",
    citation: "RSMo \u00a7 8.960",
    url: "https://revisor.mo.gov/main/OneSection.aspx?section=8.960",
    cap: "5% of the value of the contract or subcontract",
    capBps: 500,
    exceptionBps: 1000,
    exception:
      "only where no bond is required because the contract is not estimated to exceed $50,000",
    flowsDown: true,
    notes: "Formerly RSMo 34.057 (transferred 2022).",
  },
  MT: {
    name: "Montana",
    citation: "Mont. Code Ann. \u00a7 18-2-316",
    url: "https://archive.legmt.gov/bills/MCA/title_0180/chapter_0020/part_0030/section_0160/0180-0020-0030-0160.html",
    cap: "5% if the contractor is performing by the terms of the contract",
    capBps: 500,
    flowsDown: true,
    notes:
      "Covers construction contracts of the state and its agencies, counties, cities and school districts. Private jobs: the same 5% cap and flow-down in \u00a7 28-2-2110, with retainage released on final acceptance of each separately priced portion of the work.",
  },
  NC: {
    name: "North Carolina",
    citation: "N.C. Gen. Stat. § 143-134.1",
    url: "https://www.ncleg.gov/EnactedLegislation/Statutes/PDF/BySection/Chapter_143/GS_143-134.1.pdf",
    cap: "5% of each periodic payment",
    capBps: 500,
    flowsDown: false,
    notes:
      "Limits on further retainage once the project is 50% complete. Small projects carry no retainage: the text read says under $150,000, and a 2025 session bill (H1123) changes that threshold, so check the current section.",
  },
  ND: {
    name: "North Dakota",
    citation: "N.D. Cent. Code \u00a7 48-01.2-13",
    url: "https://ndlegis.gov/cencode/t48c01-2.pdf",
    cap: "10% of each estimate until 50% complete, then no more",
    capBps: 1000,
    lowerBps: 0,
    lowerWhen:
      "on estimates after the project is 50% complete (unless unsatisfactory progress or performance is documented)",
    flowsDown: false,
    notes:
      "At 95% complete the governing body may pay up to 95% of what it has retained; the rest is paid when the architect or engineer approves. Retained money may be invested for the contractor's benefit. An estimate unpaid more than 30 days after approval earns interest (\u00a7 48-01.2-14).",
  },
  NE: {
    name: "Nebraska",
    citation: "Neb. Rev. Stat. \u00a7 45-1204(1)",
    url: "https://nebraskalegislature.gov/laws/statutes.php?statute=45-1204",
    cap: "10%, and no more than 5% of each later progress payment once the work is 50% complete",
    capBps: 1000,
    lowerBps: 500,
    lowerWhen:
      "once the scope of work is 50% complete, if the work follows the contract and the contractor or subcontractor gives satisfactory and reasonable assurances of continued performance and financial responsibility",
    flowsDown: true,
    notes:
      "The Nebraska Construction Prompt Pay Act covers political subdivisions and private owners, not State of Nebraska contracts or state-paid federal-aid and state-aid projects (\u00a7 45-1202), nor homes of up to four units (\u00a7 45-1207). Retainage is released within 45 days after substantial completion, and a sub's within 10 days after the contractor receives it (\u00a7 45-1203(3)).",
  },
  NJ: {
    name: "New Jersey",
    citation: "N.J.S.A. 40A:11-16.3, 18A:18A-40.3",
    url: "https://pub.njleg.gov/statutes/",
    cap: "2% of each partial payment on a local contracting unit's contract over $100,000 (school boards: 5% without a performance bond, or once $500,000 or less is outstanding)",
    capBps: 200,
    exceptionBps: 500,
    exception:
      "only on a board of education contract where the contractor has no performance bond, or the outstanding balance is $500,000 or less (N.J.S.A. 18A:18A-40.3)",
    flowsDown: false,
    notes:
      "Applies when the contractor agrees to withholding rather than depositing bonds instead (N.J.S.A. 40A:11-16.1, 18A:18A-40.2). The amount withheld goes in an interest-bearing account and is paid in full within 45 days of final acceptance (40A:11-16.3(b)). State agency contracts are not covered by these sections.",
  },
  NV: {
    name: "Nevada",
    citation: "NRS 338.515",
    url: "https://www.leg.state.nv.us/NRS/NRS-338.html#NRS338Sec515",
    cap: "5% until 50% complete",
    capBps: 500,
    flowsDown: false,
    notes:
      "After 50% the public body may stop withholding if progress is satisfactory. Interest accrues on retainage (NRS 338.460). Department of Transportation contracts are excluded (NRS 338.480).",
  },
  NY: {
    name: "New York",
    citation: "N.Y. Gen. Mun. Law § 106-b",
    url: "https://www.nysenate.gov/legislation/laws/GMU/106-B",
    cap: "5% of each progress payment",
    capBps: 500,
    exceptionBps: 1000,
    exception: "only if the public owner does not require full performance and payment bonds",
    flowsDown: true,
    notes: "The same 5% rule applies from contractor to subcontractor.",
  },
  OH: {
    name: "Ohio",
    citation: "Ohio Rev. Code \u00a7 153.12",
    url: "https://codes.ohio.gov/ohio-revised-code/section-153.12",
    cap: "Labor paid at no less than 96% of the approved estimate (4% held); materials delivered but not yet installed paid at 92% of invoice (\u00a7 153.14)",
    capBps: 400,
    exceptionBps: 800,
    exception:
      "on materials delivered but not yet installed, which are paid at 92% of invoice (Ohio Rev. Code \u00a7 153.14)",
    flowsDown: true,
    notes:
      "No subcontract may be paid at a lower rate than the contractor. Since 30 September 2025, \u00a7 153.13 no longer stops retainage at 50% complete; the substantially completed portion's retainage is paid within 30 days, the rest within 30 days of final completion.",
  },
  OR: {
    name: "Oregon",
    citation: "ORS 279C.570(7)",
    url: "https://www.oregonlegislature.gov/bills_laws/ors/ors279C.html",
    cap: "5% of each progress payment",
    capBps: 500,
    flowsDown: false,
    notes:
      "Bonds or securities can stand in for cash retainage (ORS 279C.560). Retainage a contractor holds from its subs follows ORS 701.420 (ORS 279C.555).",
  },
  PA: {
    name: "Pennsylvania",
    citation: "62 Pa.C.S. § 3921",
    url: "https://www.palegis.us/statutes/consolidated/view-statute?txtType=HTM&ttl=62&div=0&chpt=39&sctn=21&subsctn=0",
    cap: "10% until 50% complete, then 5%",
    capBps: 1000,
    lowerBps: 500,
    lowerWhen: "once the job is 50% complete (half the retained amount is returned then)",
    flowsDown: false,
    notes: "Department of General Services contracts: 6%, then 3%.",
  },
  SC: {
    name: "South Carolina",
    citation: "S.C. Code \u00a7 11-35-3030(4)",
    url: "https://www.scstatehouse.gov/code/t11c035.php",
    cap: "3.5% of each progress payment",
    capBps: 350,
    flowsDown: true,
    notes:
      "The State Consolidated Procurement Code; it applies the same 3.5% to what a general contractor holds in a subcontract. On a state job, each contractor's or sub's work is its own division: its retainage is released when that division is certified complete, and the prime pays the sub within ten days of receiving it.",
  },
  TX: {
    name: "Texas",
    citation: "Tex. Gov't Code § 2252.032",
    url: "https://statutes.capitol.texas.gov/Docs/GV/htm/GV.2252.htm",
    cap: "10% if the contract is under $5 million; 5% at $5 million or more",
    capBps: 1000,
    lowerBps: 500,
    lowerWhen: "on a prime contract of $5 million or more",
    flowsDown: true,
    notes:
      "Dam contracts stay at 10%. A prime may not hold more from a sub than the owner holds from the prime. No retainage after the prime's work is complete.",
  },
  UT: {
    name: "Utah",
    citation: "Utah Code § 13-8-5",
    url: "https://le.utah.gov/xcode/Title13/Chapter8/13-8-S5.html",
    cap: "5% of each payment, and 5% of the total construction price",
    capBps: 500,
    flowsDown: true,
    notes:
      "Covers private nonresidential work too. Retainage sits in an interest-bearing account and is released within 45 days of the later of the billing, the certificate of occupancy or final acceptance.",
  },
  VA: {
    name: "Virginia",
    citation: "Va. Code § 2.2-4333",
    url: "https://law.lis.virginia.gov/vacode/title2.2/chapter43/section2.2-4333/",
    cap: "5% (the contractor is paid at least 95% of the earned sum)",
    capBps: 500,
    flowsDown: true,
    notes:
      "Applies to subcontracts with progress payments on public projects. Localities offer an escrow option on contracts of $200,000 or more.",
  },
  WA: {
    name: "Washington",
    citation: "RCW 60.28.011",
    url: "https://app.leg.wa.gov/rcw/default.aspx?cite=60.28.011",
    cap: "5% of moneys earned",
    capBps: 500,
    flowsDown: true,
    notes:
      "A bond can replace cash retainage. Release 60 days after completion, subject to claims and tax liens.",
  },
  WY: {
    name: "Wyoming",
    citation: "W.S. 16-6-702(b)",
    url: "https://wyoleg.gov/statutes/compress/title16.pdf",
    cap: "5% of the calculated value of any work completed",
    capBps: 500,
    flowsDown: false,
    notes:
      "Held in an account in the contractor's name assigned to the public entity, and due on the 41st day after the substantial completion notice is first published and posted (W.S. 16-6-116(a)(iii)). With satisfactory progress the entity may pay out of it early on the contractor's written request and the surety's written approval. Federally funded contracts with other retention rules are excluded (W.S. 16-6-706).",
  },
};

export const RETAINAGE_CAP_STATES = Object.keys(RETAINAGE_CAPS).sort();

export type RetainageCapCheck =
  | { kind: "unsupported"; state: string }
  | {
      kind: "checked";
      state: string;
      rule: RetainageCap;
      /** The highest rate this job holds (work, stored materials, or a line's own rate), bps. */
      jobBps: number;
      /**
       * over: above any rate the statute allows. exception: above the general cap, allowed only in
       * the statute's stated case. lower: within the cap, but above a lower rate that applies in a
       * stated case. within: at or under every rate in the rule.
       */
      verdict: "over" | "exception" | "lower" | "within";
      /** One sentence for the panel. */
      text: string;
    };

const pct = (bps: number) => `${Number((bps / 100).toFixed(2))}%`;

/**
 * The job's retainage against the state's cap on public work. `rates` are every rate the job holds
 * at: the work and stored-materials rates in force, and any line's own rate.
 */
export function retainageCapCheck(
  state: string | null | undefined,
  rates: readonly number[],
): RetainageCapCheck | null {
  const s = state?.trim().toUpperCase();
  if (!s) return null;
  const rule = RETAINAGE_CAPS[s];
  if (!rule) return { kind: "unsupported", state: s };
  const jobBps = Math.max(0, ...rates);
  const top = rule.exceptionBps ?? rule.capBps;
  const verdict =
    jobBps > top
      ? "over"
      : jobBps > rule.capBps
        ? "exception"
        : rule.lowerBps !== undefined && jobBps > rule.lowerBps
          ? "lower"
          : "within";
  const who = rule.flowsDown
    ? "The statute applies the same limit to what the prime holds from its subcontractors."
    : "This statute limits what the public owner holds from the prime; whether it also limits what your GC holds from you turns on the state's other rules and your subcontract.";
  const held = `This job holds ${pct(jobBps)}`;
  const text =
    verdict === "over"
      ? `${held}, above the ${pct(top)} ${rule.name} allows on public work (${rule.citation}). ${who}`
      : verdict === "exception"
        ? `${held}, above ${rule.name}'s ${pct(rule.capBps)} cap on public work (${rule.citation}); more is allowed ${rule.exception}. ${who}`
        : verdict === "lower"
          ? `${held}, within ${rule.name}'s ${pct(rule.capBps)} cap on public work (${rule.citation}), but the rate drops to ${pct(rule.lowerBps ?? 0)} ${rule.lowerWhen}. ${who}`
          : `${held}, within ${rule.name}'s cap on public work (${rule.citation}).`;
  return { kind: "checked", state: s, rule, jobBps, verdict, text };
}

// ---------------------------------------------------------------------------------------------
// State payment bond claims on state and local public work ("little Miller Acts")
//
// Each state's bond statute, read on the legislature's own site on 2026-11-27 (texts kept in
// ventures/pay-app-guides/sources/state-bond-claims.txt). Only the dates a statute states in
// days, months or years from a day PayApps knows (the last day of labor or material, or the day
// the public body accepted the work) are dated; the rest are listed with the day they wait for.
// A date on a weekend or an observed federal holiday moves back to the business day before (the safe
// side); state-only holidays are not modeled.

/** One step of a state bond claim. */
export interface BondClaimStep {
  /** Who must take it: everyone the bond covers, or only those not in contract with the prime. */
  who: "all" | "not-prime";
  /** What to do, starting with a verb. */
  act: string;
  citation: string;
  /** How the date is counted, in words. */
  rule: string;
  /** The statute's date, or null when it waits on a day not entered (see waitsFor). */
  statutoryOn: string | null;
  /** statutoryOn, or the business day before it on a weekend or federal holiday. */
  dueOn: string | null;
  /** The day the date is counted from, when it is not entered or not knowable here. */
  waitsFor: string | null;
}

export interface StateBondRule {
  name: string;
  /** The statute's name and sections, for the panel heading. */
  law: string;
  url: string;
  /** Read on the legislature's own site. */
  checkedOn: string;
  notes: string[];
  /**
   * The statute's own words when it reaches claimants at any tier below a subcontractor
   * (Oklahoma's "regardless of tier"), so the remote-tier caution is replaced by them.
   */
  anyTier?: string;
  /**
   * The statute's own words when it limits claimants below a subcontractor more narrowly than the
   * generic caution says (Massachusetts reaches only those in contract with the GC's own sub).
   */
  remoteTier?: string;
  /**
   * What the remedy is called when it is not a claim on the bond (Kentucky's lien on the funds the
   * public body owes the contractor, KRS 376.210): heads the panel and the reminders.
   */
  remedy?: string;
  /** Replaces "There is no lien on public work, so the bond is the security" in the reminder. */
  security?: string;
}

interface BondDays {
  lastOn: string | null;
  acceptedOn: string | null;
  /** The day a notice of completion, acceptance or cessation was recorded (California, § 9356(a)). */
  recordedOn: string | null;
  /**
   * California: the contractor says none was recorded and the 15 days after completion in which one
   * may be (§ 9204(a)) have passed, so the § 9356(b) and § 9560(b) periods (90 and 75 days) apply.
   */
  noneRecorded?: boolean;
  /** The day the lien statement was filed with the county clerk (Kentucky, KRS 376.230). */
  filedOn: string | null;
}

/** The 15th day of the nth month after the month of `iso` (Texas Gov't Code ch. 2253). */
function day15MonthsAfter(iso: string, months: number): string {
  const [y, m] = iso.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1 + months, 15)).toISOString().slice(0, 10);
}

/** The same day `n` calendar months later; a day the month lacks becomes its last day (the earlier date). */
function addMonths(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}

const LAST = "your last day of labor or material";
const ACCEPTED = "the day the public body accepted the work";

function step(
  s: Omit<BondClaimStep, "statutoryOn" | "dueOn" | "waitsFor">,
  from: string | null,
  count: ((from: string) => string) | null,
  waitsFor: string,
): BondClaimStep {
  if (!count || !from) return { ...s, statutoryOn: null, dueOn: null, waitsFor };
  const on = count(from);
  return { ...s, statutoryOn: on, dueOn: businessDayOnOrBefore(on), waitsFor: null };
}

const days = (n: number) => (iso: string) => addDays(iso, n);

export const STATE_BOND_RULES: Record<string, StateBondRule> = {
  DC: {
    name: "District of Columbia",
    law: "D.C. Code §§ 2-201.01 to 2-201.03",
    url: "https://code.dccouncil.gov/us/dc/council/code/sections/2-201.02",
    checkedOn: "2026-11-28",
    notes: [
      "A suit may be brought once you are unpaid 90 days after your last day (§ 2-201.02(a)).",
      "The notice goes by registered mail to the contractor at any place it keeps an office or does business, or its residence, or is served as the U.S. Marshal serves a summons, and states with substantial accuracy the amount claimed and who you worked for (§ 2-201.02(a)).",
      "The suit is brought in the name of the District of Columbia for your use, in the Superior Court, within one year after your last day (§ 2-201.02(b)).",
      "Payment bonds are required on District public works contracts over $25,000 and cover one-half of a contract up to $1,000,000, 40% up to $5,000,000 and $2,500,000 above that (§ 2-201.01(a)), and the Mayor may waive them (§ 2-201.01(b)): ask for the bond. A claimant who says it was not paid gets a certified copy of the bond and contract (§ 2-201.03).",
    ],
  },
  OK: {
    name: "Oklahoma",
    law: "61 O.S. §§ 1, 2",
    url: "https://www.oscn.net/applications/oscn/DeliverDocument.asp?CiteID=85198",
    checkedOn: "2026-11-28",
    anyTier:
      'Oklahoma\'s notice reaches anyone in contract with a subcontractor "regardless of tier" (61 O.S. § 2(B)(1)), so the bond covers you if you give it.',
    notes: [
      "A claimant in contract with a subcontractor, at any tier, gives written notice to the contractor and the surety within 90 days after its last day, by registered or certified mail to the contractor at any place it keeps an office or does business, with a copy to the surety, stating with substantial accuracy the amount claimed and who you worked for (61 O.S. § 2(B)(1)).",
      "The suit limit is one year from your last day, or two years if you filed a claim within that first year (61 O.S. § 2(A)). PayApps dates both; the second applies only once a claim is filed.",
      "The bond is filed with the public body that let the contract, which gives a copy to anyone claiming under it (61 O.S. § 2(A)). Bonds are required on contracts over $100,000 (61 O.S. § 1(A)).",
      "On an at-risk construction management contract, only those in direct contract with the party that furnished the bond may claim on it (61 O.S. § 2(B)(2)).",
    ],
  },
  KY: {
    name: "Kentucky",
    law: "KRS 376.195 to 376.260",
    url: "https://apps.legislature.ky.gov/law/statutes/statute.aspx?id=35308",
    checkedOn: "2026-11-28",
    remedy: "lien on public funds",
    security:
      "Kentucky gives a lien on the funds the public body owes the contractor (KRS 376.210(1)), and it reaches only the balance still unpaid when the attested copy is delivered (§ 376.210(3)), so file and deliver early: send it by a method with proof of delivery (certified mail, return receipt) and ask a construction attorney if payment is not certain.",
    notes: [
      "Kentucky is different: on state, county and city work you get a lien on the funds the public body owes the contractor, not on the property and not, under these sections, a bond claim (KRS 376.210(1)). It attaches only to the balance unpaid from the day the clerk's attested copy is delivered to the public body (§ 376.210(3)), so file and deliver as early as you can.",
      "The statement is due, whichever is later, within 60 days after the last day of the month you last furnished or by the date of substantial completion (§ 376.230(1)). PayApps dates the 60 days, which is never later than the real deadline. File it, verified by affidavit, in the county clerk's office of the county where the public owner's seat of government is (§ 376.230(2)), stating the amount due, your last day and the name of the improvement.",
      "Then deliver an attested copy to the public body and file with it a signed copy of your letter to the contractor, with the post office receipt showing you sent the contractor an attested copy by certified mail, return receipt requested, or by registered mail (§ 376.240). The public body withholds the amount from the contractor's payments (§ 376.250(1)).",
      "If the contractor does not file a written protest with the public body within 30 days of the delivery, the public body pays you the amount withheld. If it does, the public body mails you notice of the protest, and the lien is released unless you sue and have the summons served on the public body within 30 days after that notice is mailed (§ 376.250(2)-(4)).",
      "Otherwise the suit must begin within six months from filing the statement with the clerk (§ 376.260(1)), in the Circuit Court of the county where the improvement is, or of the main campus's county for a public university (§ 376.250(5)). The six months count from the day the statement is filed in the clerk's office, so keep the clerk's file-stamped copy.",
      "Claiming more than is actually due makes you liable for the damage, court costs and attorney's fees included (§ 376.220(3)). A statement that you expect to furnish, filed before you start, makes the lien relate back to that filing (§ 376.210(2)).",
      "Construction contracts over $100,000 also need a payment bond (KRS 45A.190(2)(b) for the state, 45A.435(1)(b) for local agencies), but those sections set no notice or suit dates for a claim on it: read the bond. The purchasing agency gives you a certified copy for a reasonable fee (KRS 45A.195(2), 45A.440(2)).",
    ],
  },
  AL: {
    name: "Alabama",
    law: "Ala. Code \u00a7 39-1-1",
    url: "https://alison.legislature.state.al.us/code-of-alabama?section=39-1-1",
    checkedOn: "2026-11-28",
    anyTier:
      'Alabama\'s bond covers "any person that has furnished labor, materials, or supplies for or in the prosecution of a public work" (§ 39-1-1(b)), with no tier named, so the steps above apply to you; whether a court reaches a supplier far down the chain is a question for a construction attorney.',
    notes: [
      "Alabama asks no notice to the contractor from anyone. The one notice is to the surety, of the amount claimed and the nature of the claim; registered or certified mail to any of its offices is enough, and the suit may not be filed until 45 days after it (\u00a7 39-1-1(b)). Send it as soon as payment is clearly late.",
      "If the surety or contractor does not pay in full within 45 days of the mailing, you may also recover a reasonable attorney fee and interest from the date of the notice (\u00a7 39-1-1(b)).",
      "The suit limit runs from the final settlement of the contract, a day PayApps does not know. After completion the contractor must publish a notice of completion for at least three weeks (a county newspaper, its website, or the awarding authority's notice website), and final settlement cannot come until 30 days after that notice ends (\u00a7 39-1-1(f)): watch for it, and ask the awarding authority for the settlement date.",
      "The payment bond is required on contracts of $100,000 or more (\u00a7 39-1-1(e)). On written application saying you supplied work and were not paid, the authority gives you a certified copy of the bond and contract (\u00a7 39-1-1(c)).",
    ],
  },
  WV: {
    name: "West Virginia",
    law: "W. Va. Code \u00a7 38-2-39",
    url: "https://code.wvlegislature.gov/38-2-39/",
    checkedOn: "2026-12-01",
    remoteTier:
      'West Virginia\'s bond answers for the materials, machinery, equipment and labor "delivered to him", the contractor, "for use in" the work (\u00a7 38-2-39), and names no tier: whether it reaches you below a subcontractor is a question for a West Virginia construction attorney.',
    notes: [
      "\u00a7 38-2-39 sets no notice to the contractor or the surety and no deadline for a suit on the bond, so PayApps dates nothing here. The bond itself often sets claim terms, and other West Virginia law may limit when a suit can be brought: get a copy of the bond, read its claim terms, and ask a West Virginia construction attorney before you rely on any date.",
      "With no statutory notice, PayApps suggests (the statute does not say this) sending the contractor and the surety written notice of the amount owed and who you worked for as soon as payment is late, by a method with proof of delivery such as certified mail, return receipt requested.",
      "There is no mechanics' lien on a public building or improvement or the land under it (\u00a7 38-2-39), so the bond is the security. It makes the sureties responsible to each materialman, furnisher of machinery or equipment and furnisher or performer of labor for the full value of what was delivered for the work and not paid for (\u00a7 38-2-39).",
      "The bond is recorded \"in the office of the clerk of the county court\" of the county where the work is done, and the contract is not binding until it is (\u00a7 38-2-39), so that clerk's office can give you a copy; the public body's secretary or records custodian holds the original. Instead of a surety the contractor may deposit cash or U.S. or West Virginia bonds with the public body (\u00a7 38-2-39).",
      "The bond is at least the reasonable cost of the materials, machinery, equipment and labor to complete the contract (\u00a7 38-2-39), and a construction contract let by bid goes to the lowest qualified responsible bidder, who must furnish a performance and payment bond (\u00a7 5-22-1(e)).",
    ],
  },
  AK: {
    name: "Alaska",
    law: "AS 36.25.010, 36.25.020",
    url: "https://www.akleg.gov/basis/statutes.asp#36.25.020",
    checkedOn: "2026-11-28",
    notes: [
      "A suit may be brought once you are unpaid 90 days after your last day (AS 36.25.020(a)).",
      "The notice goes by registered mail to the contractor's office, place of business or residence (or is served as a summons may be), and states with substantial accuracy the amount claimed and who you worked for (AS 36.25.020(b)).",
      "The suit limit is one year after the date of final settlement of the contract (AS 36.25.020(c)), a day PayApps does not know: ask the public body for it. The suit is brought in the name of the state or political subdivision for your use, and if your work needs a contractor registration, you must allege and prove you were registered when you contracted (AS 08.18.151).",
      "Payment bonds are required on contracts over $100,000 and cover one-half of a contract up to $1,000,000, 40% up to $5,000,000 and $2,500,000 above that (AS 36.25.010(a)(2)): on a large job the bond may not cover every claim. A municipality may exempt some contractors on projects up to $400,000 (AS 36.25.025).",
    ],
  },
  AZ: {
    name: "Arizona",
    law: "A.R.S. § 34-223",
    url: "https://www.azleg.gov/ars/34/00223.htm",
    checkedOn: "2026-11-28",
    notes: [
      "A suit may be brought once you are unpaid 90 days after your last day (§ 34-223(A)).",
      "The 90-day notice may go by any means with written third-party verification of delivery, to the contractor's office, place of business or residence, and states the amount claimed and who you worked for.",
      "The contracting body must give a certified copy of the bond and contract on written request (§ 34-223(C)).",
      "The preliminary twenty-day notice is due within 20 days after you first furnish to the jobsite. A later one is still worth giving: it covers what you furnished in the 20 days before it was served and everything after (§ 33-992.01(C), (E), which § 34-223(A)(1) applies). It may go by first class mail with a certificate of mailing, or registered or certified mail, and is served when mailed (§ 33-992.01(F)). It describes the work and its estimated total price, names you and whoever hired you, and identifies the jobsite (§ 33-992.01(C)(1)-(4)).",
    ],
  },
  CA: {
    name: "California",
    law: "Cal. Civ. Code §§ 9100-9566",
    url: "https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=CIV&sectionNum=9558",
    checkedOn: "2026-11-28",
    notes: [
      "Until you enter the day a notice of completion, acceptance or cessation was recorded, every date here counts from acceptance as if the public body recorded one that same day, the earliest the deadlines can fall. It may be recorded up to 15 days after completion (\u00a7 9204); once it is, the stop payment notice is due 30 days after the recording (\u00a7 9356(a)) and the two suits and the late bond notice move with it, so enter the recording date and PayApps counts from it. If none is ever recorded, the stop payment notice runs to 90 days after completion (\u00a7 9356(b)) and the late bond notice to 75 days (\u00a7 9560(b)); PayApps keeps the earlier dates unless you mark that none was recorded, and even then only once the 15 days in which one may be recorded have passed. Ask the public body, or the county recorder, whether and when one was recorded.",
      "Completion is the earlier of acceptance and 60 days in a row with no labor on the whole project (§ 9200; the 60 days do not apply to State Contract Act contracts). If work stopped for 60 days before acceptance, the dates run from then.",
      "The stop payment notice is signed and verified, states the amount due for work through its date (§ 9352), and goes to the public body's disbursing officer, or for a state contract to the director of the department that awarded it (§ 9354). Pay the public body $10 with it and it must tell you the deadline to sue (§ 9362).",
      "A claimant who missed the preliminary notice can still claim on the bond with written notice to the surety and the bond principal within 15 days after a notice of completion is recorded, or 75 days after completion if none is (\u00a7 9560(b), (c)). For a claimant without a direct contract with the prime, subdivision (c) does not apply once every progress payment not disputed in good faith has been made to the sub you supplied, or that sub was terminated with those payments made (\u00a7 9560(d)): give the preliminary notice on time rather than count on it.",
      "A payment bond is required on a public works contract over $25,000 (§ 9550(a)); § 9550 does not cover a state entity's contract, which Public Contract Code § 7103 bonds. A direct contractor (the prime) has no stop payment notice or bond claim (§ 9100(b)). The prevailing party in a bond suit gets a reasonable attorney's fee (§ 9564(c)).",
      "Read from california.public.law, which republishes the official text, since the official site (leginfo.legislature.ca.gov) could not be reached on the day it was read.",
    ],
  },
  CO: {
    name: "Colorado",
    law: "C.R.S. §§ 38-26-105 to 38-26-107",
    url: "https://leg.colorado.gov/sites/default/files/images/olls/crs2024-title-38.pdf",
    checkedOn: "2026-11-28",
    notes: [
      "Both steps count from the final settlement date the public body fixes and publishes, at least ten days ahead, on a contract over $150,000 (§ 38-26-107(1)): watch for the notice, or ask the public body for the date.",
      "A filed claim keeps the public body withholding funds only for 90 days after the published settlement date, unless you sue in that time and file a notice of lis pendens with it (§ 38-26-107(2)).",
      "On a county, city or school district contract over $50,000, § 38-26-105(1) also says an action on its bond must be brought within six months after the completion of the work, a day PayApps does not know.",
      "Bonds are required on local contracts over $50,000 and state contracts over $150,000 (§ 38-26-106(3)); the surety owes 8% a year interest on what it pays (§ 38-26-106(2)). Read from the 2024 printout of the Colorado Revised Statutes, the latest the General Assembly's site serves.",
    ],
  },
  FL: {
    name: "Florida",
    law: "Fla. Stat. § 255.05",
    url: "https://www.leg.state.fl.us/Statutes/index.cfm?App_mode=Display_Statute&URL=0200-0299/0255/Sections/0255.05.html",
    checkedOn: "2026-11-28",
    notes: [
      "Laborers are exempt from the notice to contractor. Notices are served as § 713.18 provides.",
      "A notice of nonpayment that includes retainage must say how much of the claim is retainage, and a willfully exaggerated one forfeits the claim.",
      "A suit for retainage has the same one-year limit but may not be brought until one of four conditions is met: the public entity paid your retainage to the contractor and the time to pass it on (§ 218.735 or § 255.073(3)) ran out; you finished your work and 70 days have passed since the contractor sent its final payment request; 160 days have passed since substantial completion (or beneficial occupancy, if the contract does not define it); or the contractor did not answer, within 10 days, your written question on any of those. If none is met in time, the one year runs on until 120 days after one is (§ 255.05(10)).",
      "The contractor can shorten the time to sue to 60 days by recording and serving a notice of contest of your claim (§ 255.05(2)(a)1).",
    ],
  },
  ID: {
    name: "Idaho",
    law: "Idaho Code § 54-1927",
    url: "https://legislature.idaho.gov/statutesrules/idstat/Title54/T54CH19/SECT54-1927/",
    checkedOn: "2026-11-27",
    notes: [
      "A suit may be brought once you are unpaid 90 days after your last day. The notice goes by registered or certified mail to the contractor's office, place of business or residence, and states the amount claimed and who you worked for.",
      "A subcontractor of the contractor sues within one year from the day final payment under its subcontract became due, a day PayApps does not know; PayApps shows one year from your last day, usually the earlier one.",
      "The contracting body gives a certified copy of the bond and the contract to anyone who submits an affidavit that they are unpaid.",
    ],
  },
  IA: {
    name: "Iowa",
    law: "Iowa Code ch. 573",
    url: "https://www.legis.iowa.gov/docs/code/573.pdf",
    checkedOn: "2026-11-28",
    notes: [
      "The claim is against the retained fund and the bond together: file an itemized, sworn, written statement with the officer, board or commission that let the contract (a county highway job: the county auditor; a farm-to-market highway job paid from farm-to-market funds: the auditor of the state department of transportation, § 573.8(1)). A claim filed after the 30 days still counts while the public body has not paid the full contract price and no action is pending (§ 573.10(2)).",
      "The action is brought in equity in the county of the improvement, not before 30 days after completion and final acceptance (§ 573.16(1)). If the contractor serves you a written demand to sue, sue within 30 days or the funds are released (§ 573.16(2)).",
      "Where the public body releases retained funds at 95% completion, the same 30 and 60 days count from the day 95% of the contract was completed instead (§ 573.15A). Ask the public body which it used.",
      "A supplier furnishing only materials to a subcontractor who furnishes only materials has no claim (§ 573.7(2)). The start-of-work notice does not apply to highway, bridge or culvert projects (§ 573.15(2)).",
    ],
  },
  LA: {
    name: "Louisiana",
    law: "La. R.S. 38:2241 to 38:2247",
    url: "https://legis.la.gov/legis/Law.aspx?d=94967",
    checkedOn: "2026-11-28",
    notes: [
      "Louisiana counts from the recordation of the public body's acceptance of the work (or of its notice of the contractor's default) in the parish mortgage records, not from your last day. Enter the day the acceptance was recorded as the acceptance date; the parish clerk of court can confirm it.",
      "The sworn statement is both filed with the public body and recorded with the recorder of mortgages of the parish where the work is (§ 38:2242(B)); a claimant who skipped it has no action on the bond (§ 38:2247(A)). The notice to the contractor goes by registered or certified mail to any office it keeps in Louisiana.",
      "A material supplier has a second route: a notice of nonpayment to the general contractor, the surety and the owner no sooner than 45 days after delivery, then a payment notice once unpaid 90 days after delivery; the surety pays within ten days (§ 38:2247(B), (C)). A supplier to a sub on a recorded contract also sends notice of nonpayment to the general contractor and the owner by certified mail within 75 days from the last day of the month of delivery, or by the end of the statutory lien period if that comes first, to keep its privilege (§ 38:2242(F)).",
      "A claimant who recovers the full sworn claim after amicable demand and 30 days unpaid is allowed 10% attorney's fees (§ 38:2246). The payment bond is required on contracts over $25,000 per project, for at least half the contract price (§ 38:2241(A)(2)).",
    ],
  },
  MA: {
    name: "Massachusetts",
    law: "Mass. Gen. Laws ch. 149, § 29",
    url: "https://malegislature.gov/Laws/GeneralLaws/PartI/TitleXXI/Chapter149/Section29",
    checkedOn: "2026-11-28",
    remoteTier:
      "Massachusetts gives the 65-day notice route only to a claimant \"having a contractual relationship with a subcontractor performing labor or both performing labor and furnishing materials pursuant to a contract with the general contractor\" (ch. 149, § 29). Read on its face, that stops at the GC's own sub's subs and suppliers: if you contracted further down the chain, the bond may not reach you, and a construction attorney can say.",
    notes: [
      "The claim is enforced by a petition in equity in the superior court. A claimant in contract with the prime may file once unpaid 65 days after the amount was due; no decree is entered before the 70th day after your last day (§ 29, second and fifth paragraphs).",
      "The 65-day notice goes by registered or certified mail to the contractor's office, place of business or residence, or as civil process may be served, and states the amount claimed and who you worked for.",
      "Specially fabricated material is covered only if the sub's supplier tells the contractor of the order and its amount within 20 days after the written final approval to use it.",
      "The bond is required on public works contracts over $25,000 and must be for at least one-half of the contract price, so if it is only half, on a troubled job it may not cover every claim. A decree for a claimant includes reasonable legal fees, based on the time spent and the results (§ 29, first and fifth paragraphs).",
    ],
  },
  MD: {
    name: "Maryland",
    law: "Md. Code, State Fin. & Proc. §§ 17-108, 17-109",
    url: "https://mgaleg.maryland.gov/mgawebsite/Laws/StatuteText?article=gsf&section=17-108&enactments=false",
    checkedOn: "2026-11-27",
    notes: [
      "A suit may be brought once you are unpaid 90 days after your last day (§ 17-108(a)).",
      "The notice goes by certified mail to the contractor's residence or a place where it has an office or does business, and states with substantial accuracy the amount claimed and who you worked for (§ 17-108(b)(2)).",
      "A contract term that waives the right to sue on the bond, or makes it wait on the public body paying, is void (§ 17-108(d)).",
      "These sections govern payment security on contracts subject to the subtitle. A county or city job's bond may rest on local law: read the bond.",
    ],
  },
  ME: {
    name: "Maine",
    law: "14 M.R.S. § 871",
    url: "https://legislature.maine.gov/statutes/14/title14sec871.html",
    checkedOn: "2026-11-28",
    notes: [
      "A suit may be brought once you are unpaid 90 days after your last day, in the county where the work is (§ 871(4), (6)).",
      "The notice goes by registered or certified mail to any place the contractor keeps an office or does business, or its residence, and states with substantial accuracy the amount claimed and who you worked for.",
      "A material supplier whose claim cannot be worked out until the public body sets the final quantity estimates has 90 days, and one year to sue, from that determination instead (§ 871(4)).",
      "The payment bond is required on contracts over $125,000, and the contracting body gives a certified copy of the bond and contract to an unpaid claimant who asks in writing.",
    ],
  },
  MO: {
    name: "Missouri",
    law: "Mo. Rev. Stat. § 107.170",
    url: "https://revisor.mo.gov/main/OneSection.aspx?section=107.170",
    checkedOn: "2026-11-27",
    notes: [
      "Only a remote supplier gives a notice: a material supplier in contract with a second-tier or lower subcontractor, or with another supplier (§ 107.170.2). Subcontractors at any tier give none.",
      "This section states no suit deadline; read the bond and ask a construction attorney.",
      "The bond is required on public works estimated to cost more than $50,000 (§ 107.170.2).",
    ],
  },
  MI: {
    name: "Michigan",
    law: "MCL 129.207, 129.209",
    url: "https://www.legislature.mi.gov/Laws/MCL?objectName=mcl-129-207",
    checkedOn: "2026-11-27",
    notes: [
      "A suit may be brought once you are unpaid 90 days after your last day (MCL 129.207).",
      "Both notices go by certified mail to the principal contractor (and the 90-day notice to the governmental unit too), at any place where it keeps a business or residence.",
      "The suit limit runs from the day final payment was made to the principal contractor (MCL 129.209), a day PayApps does not know: ask the public body when it paid the prime.",
    ],
  },
  MN: {
    name: "Minnesota",
    law: "Minn. Stat. § 574.31",
    url: "https://www.revisor.mn.gov/statutes/cite/574.31",
    checkedOn: "2026-11-27",
    notes: [
      "Everyone furnishing labor and materials gives the notice, first-tier subs included, personally or by certified mail to the surety and the contractor at the addresses stated in the bond. The notice specifies the nature and amount of the claim, and a notice substantially in the form the statute gives is sufficient (§ 574.31, subd. 2(a)).",
      "If the contractor's bond fails to state both its and the surety's addresses (§ 574.28), no notice is needed (subd. 2(b)).",
      "The one-year suit limit can be extended by a written stipulation with the surety, or by a certified-mail notice to the surety 90 days before the limit that it does not object to within 30 days (subd. 2(d)).",
    ],
  },
  NV: {
    name: "Nevada",
    law: "NRS 339.035, 339.055",
    url: "https://www.leg.state.nv.us/NRS/NRS-339.html",
    checkedOn: "2026-11-27",
    notes: [
      "A suit may be brought once you are unpaid 90 days after your last day (NRS 339.035(1)).",
      "Both notices go by registered or certified mail to the contractor's office, place of business or residence, and state the amount claimed and who you worked for (NRS 339.035(2)).",
      "Payment bonds are required on public work contracts over $100,000, other than the highway contracts of NRS chapter 408 (NRS 339.025).",
    ],
  },
  NJ: {
    name: "New Jersey",
    law: "N.J.S.A. 2A:44-143 to 2A:44-148",
    url: "https://pub.njleg.gov/statutes/",
    checkedOn: "2026-11-28",
    notes: [
      "If you have no direct contract with the prime, give the prime written notice that you are a beneficiary of the bond before you start any work, by certified mail or another way that gives proof of delivery. Late notice is not fatal, but your bond rights run only from the day it is given (\u00a7 2A:44-145, first paragraph).",
      "The bond covers subcontractors and suppliers in contract with the prime and those in contract with a first-tier subcontractor; a claimant further down is not a beneficiary (\u00a7 2A:44-143(a)(1)).",
      "The statement of the amount due goes to the sureties on the bond, and the suit clock needs it sent to the contractor too: no suit until 90 days after both have it, and in no event later than one year from your last day (\u00a7\u00a7 2A:44-145, 2A:44-146). Send it early enough that the 90 days end well before the year does.",
      "The public body may waive the bond on contracts up to $200,000 (the State's building division) or $100,000 (a county, municipality or school district), or set it below 100% (\u00a7 2A:44-143(a)(2), (3)): ask the public body for the bond before you rely on it.",
      "Money the State, a county, a municipality or a school district pays the contractor on a public improvement is a trust fund until labor and material claims on that contract are paid (\u00a7 2A:44-148).",
    ],
  },
  PA: {
    name: "Pennsylvania",
    law: "Public Works Contractors' Bond Law of 1967 (Act 385) \u00a7 4; 62 Pa.C.S. \u00a7 903(d); 42 Pa.C.S. \u00a7 5523(3)",
    url: "https://www.palegis.us/statutes/unconsolidated/law-information?sessYr=1967&sessInd=0&actNum=385",
    checkedOn: "2026-11-28",
    notes: [
      "Two statutes: a Commonwealth agency's job is under the Procurement Code, 62 Pa.C.S. \u00a7 903 (bonds on contracts over $100,000, adjusted yearly), and a county, city, borough, township, school district or authority's job under the Public Works Contractors' Bond Law of 1967 (bonds on contracts over $10,000 for most local bodies, \u00a7 3.1). The claim steps are the same.",
      "Anyone may sue once unpaid 90 days after your last day (Act 385 \u00a7 4(a); \u00a7 903(d)(1)).",
      "The 90-day notice states with substantial accuracy the amount claimed and who you worked for. Under Act 385 it goes by registered or certified mail to the contractor's office, under \u00a7 903 by registered mail; either may instead be served the way a summons is.",
      "The one-year limit on actions on a payment bond (42 Pa.C.S. \u00a7 5523(3)) does not say which day it counts from, so PayApps does not date it. On the safe side, file within one year of your last day, and ask a construction attorney which day the courts use.",
      "On an affidavit that you furnished work and were not fully paid, the contracting body gives you a certified copy of the bond and the contract for its copying cost (Act 385 \u00a7 6).",
    ],
  },
  OR: {
    name: "Oregon",
    law: "ORS 279C.600-279C.610",
    url: "https://www.oregonlegislature.gov/bills_laws/ors/ors279C.html",
    checkedOn: "2026-11-27",
    notes: [
      "Everyone gives the notice of claim, first-tier subs included, to the contractor and the contracting agency, by registered or certified mail or by hand, in the form ORS 279C.605(3) sets out.",
      "A claim for an employee benefit fund contribution has 200 days instead of 180 (ORS 279C.605(2)).",
    ],
  },
  NC: {
    name: "North Carolina",
    law: "N.C. Gen. Stat. §§ 44A-27, 44A-28",
    url: "https://www.ncleg.gov/EnactedLegislation/Statutes/HTML/BySection/Chapter_44A/GS_44A-27.html",
    checkedOn: "2026-11-27",
    notes: [
      "A suit may be brought once you are unpaid 90 days after your last day (§ 44A-27(a)).",
      "The suit limit is the longer of one year from your last day and one year from final settlement with the contractor (§ 44A-28(b)); PayApps shows the first, the earlier one.",
      "Notices go by certified mail or USPS signature confirmation to the contractor's office, or to the agent named in the contractor's project statement (§ 44A-27(c)).",
      "On a claim over $20,000, the part above $20,000 covers only labor and material from 75 days before you served the notice of public subcontract, unless the contractor did not send the bond copy you asked for (§ 44A-27(b), (e)).",
    ],
  },
  NY: {
    name: "New York",
    law: "N.Y. State Fin. Law § 137",
    url: "https://www.nysenate.gov/legislation/laws/STF/137",
    checkedOn: "2026-11-27",
    notes: [
      "A suit may be brought once you are unpaid 90 days after your last day (§ 137(3)).",
      "The notice is delivered personally or by registered mail to the contractor's office, place of business or residence; a notice the contractor actually receives another way also counts.",
      "This section governs bonds furnished under it. A city, county or authority job's bond may rest on another statute: read the bond.",
    ],
  },
  OH: {
    name: "Ohio",
    law: "Ohio Rev. Code § 153.56",
    url: "https://codes.ohio.gov/ohio-revised-code/section-153.56",
    checkedOn: "2026-11-27",
    notes: [
      "The suit may not be brought until 60 days after you furnish the statement (§ 153.56(B)).",
      "A sub or supplier not in contract with the principal contractor, on labor or materials costing more than $30,000, recovers only for work from 21 days before it served the notice of furnishing (§ 153.56(C), (D)); serve it when you start.",
    ],
  },
  TX: {
    name: "Texas",
    law: "Tex. Gov't Code ch. 2253",
    url: "https://statutes.capitol.texas.gov/Docs/GV/htm/GV.2253.htm",
    checkedOn: "2026-11-27",
    notes: [
      "Every month of unpaid work has its own notice date: PayApps dates the month of your last day, and the notices for earlier unpaid months were due sooner.",
      "A sub of a sub whose contract provides for retainage must also tell the prime so by the 15th day of the 2nd month after it starts work (§ 2253.047(b)).",
      "A suit may be brought if the claim is unpaid on the 61st day after the notice is mailed (§ 2253.073).",
      "Payment bonds are required on contracts over $25,000, or over $50,000 for a municipality (§ 2253.021).",
    ],
  },
  UT: {
    name: "Utah",
    law: "Utah Code §§ 63G-6a-1103, 38-1b-202",
    url: "https://le.utah.gov/xcode/Title63G/Chapter6a/63G-6a-S1103.html",
    checkedOn: "2026-11-27",
    notes: [
      "A suit may be brought once you are unpaid 90 days after your last day, in a county where the contract was to be performed; the prevailing party gets reasonable attorney fees (§ 63G-6a-1103(4)).",
      "The preliminary notice is filed with the State Construction Registry, not mailed, and is required of every subcontractor except one in contract with the owner and a laborer paid wages. Filed late, it covers only work from five days after filing (§ 38-1b-202(4), (5)).",
      "Since 6 May 2026 the Division of Facilities Construction and Management need not take a payment bond on contracts it administers (§ 63G-6a-1103(5)): ask whether there is one.",
    ],
  },
  DE: {
    name: "Delaware",
    law: "29 Del. C. § 6962(d)(9)",
    url: "https://delcode.delaware.gov/title29/c069/sc04/index.html",
    checkedOn: "2026-11-28",
    notes: [
      "Delaware's statute asks for no notice: every firm furnishing material or labor under the contract may sue on the bond in the agency's name (§ 6962(d)(9)d).",
      "Both limits count from the prime contractor's day, not yours: three years after the last work was done on the contract, or one year after the contractor ceased work if the bond says so. Read the bond. A suit within a year of your own last day is inside either limit.",
      "This section covers large public works contracts let by a Delaware agency; a limit the section does not provide for, written into the bond, cannot be raised as a defense (§ 6962(d)(9)e).",
    ],
  },
  KS: {
    name: "Kansas",
    law: "K.S.A. 60-1111",
    url: "https://www.ksrevisor.gov/statutes/chapters/ch60/060_011_0011.html",
    checkedOn: "2026-11-28",
    notes: [
      "The statute asks for no notice before suit; the one limit is six months from completion of the public improvement, a day PayApps does not know. Ask the public body when the project was complete, and do not wait for acceptance.",
      "The bond is required on contracts over $100,000 and is filed with the clerk of the district court of the county where the work is (K.S.A. 60-1111(a), (b)): ask the clerk for a copy.",
      "A state contract secured by a certificate of deposit instead of a bond takes a claim with the director of purchases (K.S.A. 60-1111(c)), who holds the certificate at least six months after final acceptance and may pay a claim the contractor does not dispute; a disputed one goes to the district court of the county of the work (K.S.A. 60-1112(b), (c)(2)).",
    ],
  },
  NE: {
    name: "Nebraska",
    law: "Neb. Rev. Stat. §§ 52-118 to 52-118.02",
    url: "https://nebraskalegislature.gov/laws/statutes.php?statute=52-118.01",
    checkedOn: "2026-11-28",
    notes: [
      "A suit may be brought once you are unpaid 90 days after your last day (§ 52-118.01).",
      "The notice goes by registered or certified mail to the contractor's office, place of business or residence, and states the amount claimed and who you worked for (§ 52-118.01).",
      "The suit limit runs from the final settlement of the prime contract (§ 52-118.02), which the Nebraska Supreme Court reads as the public body's recorded finding that the contract is complete and final payment is due: ask the public body for that date.",
      "Bonds are required on state projects over $15,000 and local ones over $10,000 (§ 52-118(2)).",
    ],
  },
  RI: {
    name: "Rhode Island",
    law: "R.I. Gen. Laws §§ 37-12-2, 37-12-5",
    url: "https://webserver.rilegislature.gov/Statutes/TITLE37/37-12/37-12-2.htm",
    checkedOn: "2026-11-28",
    notes: [
      "A suit may be brought once you are unpaid 90 days after your last day (§ 37-12-2).",
      "The notice goes by certified mail to the contractor's office, place of business or residence, and states the amount claimed and who you worked for (§ 37-12-2).",
      "The suit limit is two years, or the bond's own limit if that is longer (§ 37-12-5); PayApps shows the two years.",
    ],
  },
  MT: {
    name: "Montana",
    law: "Mont. Code Ann. §§ 18-2-204, 18-2-206",
    url: "https://mca.legmt.gov/bills/mca/title_0180/chapter_0020/part_0020/section_0040/0180-0020-0020-0040.html",
    checkedOn: "2026-11-28",
    notes: [
      "Everyone the bond covers, first-tier subs included, files the written notice of claim with the public body (not the contractor) within 90 days after the contract is complete and the body accepts the work by affirmative action (§ 18-2-204). The statute gives the form: the public body's name, yours, the amount, the principal and surety, and the work.",
      "A supplier of materials or supplies to a subcontractor also gives the contractor a notice of a right of action on the security, personally or by certified mail, within 30 days after the first delivery (§ 18-2-206); no other kind of notice counts. It does not apply to labor.",
      "Part 2 of Title 18, chapter 2 sets no suit limit of its own; ask a Montana construction attorney which limit applies. Attorney fees go to the prevailing party, but not for a suit brought within 30 days of the notice (§ 18-2-207).",
    ],
  },
  ND: {
    name: "North Dakota",
    law: "N.D. Cent. Code §§ 48-01.2-11, 48-01.2-12",
    url: "https://www.ndlegis.gov/cencode/t48c01-2.pdf",
    checkedOn: "2026-11-28",
    notes: [
      "A suit may be brought once you are unpaid 90 days after your last day (§ 48-01.2-11).",
      "The notice goes by registered mail to the contractor's office, place of business or residence, and states the amount claimed and who you worked for (§ 48-01.2-11).",
      "Bonds are required on public improvements over $250,000, and the bond also covers interest at the § 13-01-14 rate on bills and claims not paid within 90 days (§ 48-01.2-10(1)). The governing body gives a certified copy of the bond and contract to a claimant who files an affidavit of nonpayment (§ 48-01.2-11).",
    ],
  },
  SC: {
    name: "South Carolina",
    law: "S.C. Code § 11-35-3030(2)(c), (d)",
    url: "https://www.scstatehouse.gov/code/t11c035.php",
    checkedOn: "2026-11-28",
    notes: [
      "A suit may be brought once you are unpaid 90 days after your last day (§ 11-35-3030(2)(c)).",
      "A remote claimant (in contract with a sub or supplier of the bonded contractor) serves the notice personally or by registered or certified mail at the contractor's permanent office or its address on the Department of Labor, Licensing and Regulation's records, stating the amount and who you worked for.",
      "A remote claimant's claim is capped at what the contractor owes the party you worked for, unless you sent the contractor a notice of furnishing (in the form of § 29-5-20(B)) earlier: send one when you start.",
      "This is the State Procurement Code, for state agencies' construction; a county, city or school district with its own procurement code may set its own bond terms. Ask for the bond.",
    ],
  },
  SD: {
    name: "South Dakota",
    law: "S.D. Codified Laws §§ 5-21-1 to 5-21-7",
    url: "https://sdlegislature.gov/Statutes/5-21-6",
    checkedOn: "2026-11-28",
    notes: [
      "South Dakota's statute asks for no notice to the contractor. To sue, apply to the public body with an affidavit that you supplied labor or material and were not paid, and it furnishes a certified copy of the contract and bond (§ 5-21-6).",
      "The suit is brought in the public body's name in the circuit court of the county where the work is, and not until six months after complete performance and final settlement of the contract (unless the public body itself sues sooner); it must then be brought within one year. Only one action is brought: others join it within a year from completion of the work. Ask the public body for its final settlement date.",
      "If the public body took no bond, it is liable itself, but the action must be brought within 90 days from its acceptance of the work (§ 5-21-2).",
    ],
  },
  VA: {
    name: "Virginia",
    law: "Va. Code § 2.2-4341",
    url: "https://law.lis.virginia.gov/vacode/title2.2/chapter43/section2.2-4341/",
    checkedOn: "2026-11-27",
    notes: [
      "A suit may be brought once you are unpaid 90 days after your last day (§ 2.2-4341(A)).",
      "The notice goes by registered or certified mail to the contractor's office. Retainage claims are not subject to the 90-day notice limit (§ 2.2-4341(B)).",
      "A waiver of the right to sue on the bond is void unless written, signed and made after you performed (§ 2.2-4341(D)).",
    ],
  },
  WA: {
    name: "Washington",
    law: "RCW 39.08.030, 39.08.065",
    url: "https://app.leg.wa.gov/rcw/default.aspx?cite=39.08.030",
    checkedOn: "2026-11-28",
    notes: [
      "The notice is filed with the public body, not the contractor, in the form RCW 39.08.030(1) sets out (the public body, your name, the amount, the principal and surety, and the work), signed by you, and becomes a public record (RCW 39.08.030(1)(b)).",
      "The court adds reasonable attorneys' fees for a claimant who recovers, but not in a suit brought before 30 days after the notice is filed (RCW 39.08.030(1)(b)).",
      "RCW 39.08.030 states no suit deadline; read the bond and ask a construction attorney.",
    ],
  },
  WY: {
    name: "Wyoming",
    law: "W.S. 16-6-112 to 16-6-117",
    url: "https://wyoleg.gov/statutes/compress/title16.pdf",
    checkedOn: "2026-11-28",
    anyTier:
      'Wyoming\'s bond is for the use and benefit of "any person performing any work or labor or furnishing any material or goods of any kind which were used in the execution of the contract" (W.S. 16-6-112(a)(ii)), with no tier named, so the steps above apply to you; whether a court reaches a supplier far down the chain is a question for a construction attorney.',
    notes: [
      "The statute asks for no notice before suit, from any tier. When you sue, notify the obligee named in the bond (the public entity) of the action, the parties, the bond and the amount and nature of your claim; no judgment is entered for 30 days after that notice (W.S. 16-6-113).",
      "The suit limit is one year after the date of final completion, which the public entity posts on the state procurement website or its own (W.S. 16-6-115, 16-6-116(a)(iv)): look it up there.",
      "Watch for the notice of substantial completion the public entity publishes for two weeks: on the forty-first day after it the GC is paid its retainage (W.S. 16-6-116(a)(ii), (iii)), so raise an unpaid balance before then.",
      "Before that payment the contractor files a sworn statement that every claim is paid or disputed; a disputed claim may be filed as a claim against the contractor's surety bond (W.S. 16-6-117).",
      "Bonds are required on contracts over $150,000; smaller contracts may carry another guarantee the public entity approves (W.S. 16-6-112(a)).",
    ],
  },
  HI: {
    name: "Hawaii",
    law: "HRS §§ 103D-324, 103D-325",
    url: "https://data.capitol.hawaii.gov/hrscurrent/Vol02_Ch0046-0115/HRS0103D/HRS_0103D-0324.htm",
    checkedOn: "2026-11-29",
    notes: [
      "Everyone the bond covers, first-tier subs included, gives the notice: written notice to the contractor and the surety within 90 days from your last day, stating with substantial accuracy the amount claimed and who you worked for. It is a condition of the suit (§ 103D-324(d)).",
      "Serve it by registered or certified mail to the contractor and the surety at any place they keep an office or do business, or in any way a summons may be served (§ 103D-324(d)).",
      "A suit may be brought once you are unpaid 90 days after your last day, in the circuit court of the circuit where the project is (§ 103D-324(d), (e)).",
      "The suit limit is one year after the last labor or material on the whole contract (§ 103D-324(e)), a day PayApps does not know. PayApps dates one year from your own last day, which is never later.",
      "The payment bond is required on construction contracts over $25,000, for 100% of the price, unless the policy board's rules say otherwise (§ 103D-324(a)). If it cannot pay every claim, the State is paid first and claimants share the rest pro rata (§ 103D-324(d)). Anyone may get a certified copy of the bond from the State for the cost of copying and postage (§ 103D-325(b)).",
    ],
  },
  MS: {
    name: "Mississippi",
    law: "Miss. Code Ann. §§ 31-5-51, 31-5-53",
    url: "https://billstatus.ls.state.ms.us/documents/2024/pdf/HB/1000-1099/HB1060PS.pdf",
    checkedOn: "2026-12-05",
    remoteTier:
      'Mississippi\'s bond protects only "Subcontractors and material suppliers of the contractor", "Sub-subcontractors and material suppliers of those subcontractors" and laborers on the site (§ 31-5-51(4)). If you contracted further down the chain than a sub of the GC\'s own sub, the bond does not reach you on its face, and a construction attorney can say.',
    notes: [
      "A suit may be brought once you are unpaid 90 days after your last day, for the amount due and unpaid when you sue, provided the public authority or its architect or engineers approved the work where approval is required, or are withholding it because of the contractor's unreasonable acts (§ 31-5-51(2)). If the amount is subject to conditions in your contract, the suit is put on hold until they are met.",
      "Only a claimant in contract with a subcontractor, and not with the contractor, gives the notice: written, to the contractor within 90 days from your last day, stating with substantial accuracy the amount claimed and who you worked for. Deliver it in person or mail it certified, return receipt requested, to the contractor or the surety at any place it keeps an office or does business; without it you cannot sue (§ 31-5-51(3)).",
      'The suit limit is one year after your own last day, "and not later" (§ 31-5-53(b)), brought in the county where the contract or part of it was performed, or where the principal or the surety can be served (§ 31-5-53(c)).',
      "Text read from the Legislature's own bill texts, which reprint each section in full: § 31-5-51 in 2024 House Bill 1060 and § 31-5-53 in 2004 House Bill 1581 (as sent to the Governor). A later amendment to either section would not show there; the bond threshold in § 31-5-51(5) was the subject of that 2024 bill, so ask the public body whether your contract carries a payment bond.",
    ],
  },
  AR: {
    name: "Arkansas",
    law: "Ark. Code Ann. §§ 18-44-503, 18-44-508",
    url: "https://arkleg.state.ar.us/Home/FTPDocument?path=%2FACTS%2F2021R%2FPublic%2FACT986.pdf",
    checkedOn: "2026-12-06",
    notes: [
      "A payment bond for the full contract sum is required on a public construction contract over $50,000 let by the State, a county, a city, a school district or another local taxing unit, and it covers all claims for labor and materials necessary or used for the contract, including equipment rental, testing fees and fuel (§ 18-44-503(a), (b)).",
      "Only a claimant with no contract, express or implied, with the contractor that furnished the bond gives the notice: written, to the contractor and its surety within 90 days after your last day, stating the amount claimed and who you worked for. Serve it by any means that gives written third-party proof of delivery to the contractor's residence or any place it keeps an office or does business, or as the rules of civil procedure allow for serving process (§ 18-44-508(d)).",
      "The suit limit is one year from the final payment on the contract or the day the prime contractor on the bond stops work on it, whichever comes first (§ 18-44-508(b)), days PayApps does not know. Ask the public body when final payment is made, and do not wait for it if the GC has left the job. The suit may not be brought outside Arkansas (§ 18-44-508(e)).",
      "Text read from Act 986 of 2021 (House Bill 1855) on the Arkansas Legislature's site, which rewrote these sections and struck the old one-year-from-final-payment limit in § 22-9-403 so that public bonds follow § 18-44-508. It is the latest amendment found; a 2023 or 2025 change would not show there.",
    ],
  },
  NM: {
    name: "New Mexico",
    law: "NMSA 1978, §§ 13-4-18, 13-4-19",
    url: "https://nmonesource.com/nmos/nmsa/en/item/4378/index.do",
    checkedOn: "2026-11-29",
    notes: [
      "A suit may be brought once you are unpaid 90 days after your last day (§ 13-4-19(B)).",
      "Only a claimant in contract with a subcontractor, and not with the contractor, gives the notice: written, to the contractor within 90 days from your last day, stating with substantial accuracy the amount claimed and who you worked for, by registered mail to any place the contractor keeps an office or does business or to its residence, or served as a summons may be (§ 13-4-19(B)).",
      "The suit is brought in the name of the state for your use, in the district court of a district where the contract was performed or where you reside, and you must notify the obligee named in the bond (the public body) that it has begun, stating the amount; no judgment is entered within 30 days after that notice (§ 13-4-19(C), (D)).",
      "The suit limit is one year after the date of final settlement of the contract, the date the public body sets in its final closing and settlement with the contractor (§ 13-4-19(D)), a day PayApps does not know. On an affidavit that you supplied work and were not paid, the public body gives you a certified copy of the bond and contract and, once settled, a certified statement of the settlement date (§ 13-4-19(E)): ask for it.",
      "The payment bond is required on construction contracts over $25,000, for 100% of the price, though the purchasing office may lower it to no less than 50% before bids are sought (§ 13-4-18(A), (C)); under $25,000 it is the public body's choice (§ 13-4-18(E)). If the bond cannot pay every claim in full, claimants share pro rata (§ 13-4-19(C)).",
      "The annotations to the official compilation report that the New Mexico Supreme Court applies the Act to third-tier suppliers (State ex rel. W.M. Carroll & Co. v. K.L. House Constr. Co., 1982-NMSC-150), and that sums due are set by your contract with the party you dealt with (§ 13-4-19(B)).",
    ],
  },
  CT: {
    name: "Connecticut",
    law: "C.G.S. \u00a7\u00a7 49-41, 49-41a, 49-42",
    url: "https://www.cga.ct.gov/current/pub/chap_847.htm#sec_49-42",
    checkedOn: "2026-12-03",
    notes: [
      "Everyone the bond covers, first-tier subs included, serves the notice of claim on the surety that issued the bond, with a copy to the contractor named as its principal, within 180 days after your last day of work or materials (\u00a7 49-42(a)(1)). A claimant in contract with a subcontractor but not with the contractor has the same right on giving that notice (\u00a7 49-42(a)(2)).",
      "You may serve it once you are unpaid 60 days after the payment date \u00a7 49-41a(a) sets (the prime pays within 30 days after the public body pays it for work on a requisition), or, for work or materials on no requisition or estimate, 60 days after you supplied them (\u00a7 49-42(a)(1)). PayApps does not know the public body's payment date, so it dates only the 180-day limit.",
      "The notice states with substantial accuracy the amount claimed and who you worked for, and gives a detailed description of the bonded project. Serve it by registered or certified mail, postage prepaid, to any office where the surety and the principal do business, or in any way civil process may be served (\u00a7 49-42(a)(1)). A \u00a7 49-41a(c) notice to the party that owes you, if it says all that, counts when a copy reaches the surety and the principal in time.",
      "Retainage has its own clock: the notice is due 180 days after the retainage payment date \u00a7 49-41a(a) sets, and a suit only for retainage within one year after that retainage was due (\u00a7 49-42(a)(1), (b)). PayApps dates both steps from your last day; check the retainage dates against when the public body paid the prime.",
      "Within 90 days after the notice the surety must pay the claim, or the part not in good faith dispute, and serve you a notice denying the rest. If it does not, it owes your reasonable attorneys' fees and costs incurred after that to recover what is found due (\u00a7 49-42(a)(1)).",
      "If the surety denies the claim, the suit is brought in your own name in the Superior Court for the judicial district where the contract was to be performed, within one year after your last day (\u00a7 49-42(a)(2), (b)). The judgment awards the prevailing party costs and interest at your contract's rate, or the \u00a7 37-3a rate if it names none, from the date the notice was served (\u00a7 49-42(a)(2)).",
      "Separately, the prime must pay a sub within 30 days after the public body pays it, and each sub its own subs within 30 days after it is paid. If not, your claim sent by registered or certified mail starts interest at 1% a month ten days after it is received, and you may demand the amount be put in an interest-bearing escrow account in a Connecticut bank (\u00a7 49-41a(a), (c)).",
      "The payment bond is required on state and municipal contracts over $100,000, in the amount of the contract (\u00a7 49-41(a)). If a political subdivision fails to get the bond, you have the same right of action against it as against a surety (\u00a7 49-41(d)). Rented or leased equipment and machinery count as materials (\u00a7 49-42(c)).",
    ],
  },
};

export const STATE_BOND_STATES = Object.keys(STATE_BOND_RULES).sort();

function stateBondSteps(state: string, d: BondDays): BondClaimStep[] {
  const L = d.lastOn;
  const A = d.acceptedOn;
  switch (state) {
    case "DC":
      return [
        step(
          {
            who: "not-prime",
            act: "Give the contractor written notice of your claim by registered mail",
            citation: "D.C. Code § 2-201.02(a)",
            rule: `within 90 days from ${LAST}`,
          },
          L,
          days(90),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the payment bond in the name of the District, in the Superior Court",
            citation: "D.C. Code § 2-201.02(b)",
            rule: `within one year after ${LAST}`,
          },
          L,
          addOneYear,
          LAST,
        ),
      ];
    case "OK":
      return [
        step(
          {
            who: "not-prime",
            act: "Give the contractor and the surety written notice of your claim by registered or certified mail",
            citation: "61 O.S. § 2(B)(1)",
            rule: `within 90 days from ${LAST}`,
          },
          L,
          days(90),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "File a claim on the bond, or bring suit on it",
            citation: "61 O.S. § 2(A)",
            rule: `within one year from ${LAST}`,
          },
          L,
          addOneYear,
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the bond, if you filed a claim within the first year",
            citation: "61 O.S. § 2(A), claim filed",
            rule: `within two years from ${LAST}`,
          },
          L,
          (from) => addOneYear(addOneYear(from)),
          LAST,
        ),
      ];
    case "KY": {
      // § 376.230(1): 60 days after the last day of the month of the last furnishing, or substantial
      // completion if later; the 60 days are the earlier, so the safe date.
      const monthEnd = (iso: string) => {
        const [y, m] = iso.split("-").map(Number) as [number, number, number];
        return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
      };
      const FILED = "the day you file the lien statement with the county clerk";
      // Once the filing day is entered, the filing step is done (no longer dated, so the reminders
      // move on), the delivery is due at once (the statute sets no day: undated, nothing waited on)
      // and the six-month suit of § 376.260(1) is dated from it.
      const F = d.filedOn;
      const file: BondClaimStep = F
        ? {
            who: "all",
            act: "File a lien statement, verified by affidavit, with the county clerk where the public owner's seat of government is",
            citation: "KRS 376.230",
            rule: `filed on ${F}`,
            statutoryOn: null,
            dueOn: null,
            waitsFor: null,
          }
        : step(
            {
              who: "all",
              act: "File a lien statement, verified by affidavit, with the county clerk where the public owner's seat of government is",
              citation: "KRS 376.230",
              rule: `within 60 days after the last day of the month of ${LAST}, or by substantial completion if later; dated from the first, the earlier`,
            },
            L,
            (from) => addDays(monthEnd(from), 60),
            LAST,
          );
      const deliver = {
        who: "all" as const,
        act: "Deliver the attested copy to the public body, with your certified-mail letter sending one to the contractor and its receipt",
        citation: "KRS 376.240",
        rule: "as soon as the statement is filed: the lien reaches only the balance unpaid from the delivery",
      };
      return [
        file,
        F
          ? {
              ...deliver,
              rule: `now: the statement was filed on ${F}, and the lien reaches only the balance unpaid from the delivery`,
              statutoryOn: null,
              dueOn: null,
              waitsFor: null,
            }
          : step(deliver, null, null, FILED),
        step(
          {
            who: "all",
            act: "Bring suit to enforce the lien in the Circuit Court of the county where the improvement is",
            citation: "KRS 376.260(1)",
            rule: F
              ? `within six months from filing the statement on ${F}; within 30 days after the public body mails you notice of a contractor's protest, if one is filed (§ 376.250(4)), which comes first if it does`
              : "within six months from filing the statement; within 30 days after the public body mails you notice of a contractor's protest, if one is filed (§ 376.250(4))",
          },
          F,
          (from) => addMonths(from, 6),
          FILED,
        ),
      ];
    }
    case "AL":
      return [
        step(
          {
            who: "all",
            act: "Give the surety written notice of the amount and nature of your claim, then bring suit on the payment bond",
            citation: "Ala. Code \u00a7 39-1-1(b)",
            rule: "the suit not until 45 days after the notice to the surety, and within one year from the date of final settlement of the contract",
          },
          null,
          null,
          "the date of final settlement of the contract",
        ),
      ];
    case "WV":
      return [
        step(
          {
            who: "all",
            act: "Make your claim on the payment bond as the bond's own terms say",
            citation: "W. Va. Code \u00a7 38-2-39",
            rule: "the statute sets no notice and no suit date, so read the bond's claim terms and ask a West Virginia construction attorney about the time to sue",
          },
          null,
          null,
          "the bond's own claim terms",
        ),
      ];
    case "AK":
      return [
        step(
          {
            who: "not-prime",
            act: "Give the contractor written notice of your claim by registered mail",
            citation: "AS 36.25.020(b)",
            rule: `within 90 days from ${LAST}`,
          },
          L,
          days(90),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the payment bond in the name of the state or political subdivision",
            citation: "AS 36.25.020(c)",
            rule: "within one year after the date of final settlement of the contract",
          },
          null,
          null,
          "the final settlement of the prime contract",
        ),
      ];
    case "WY":
      return [
        step(
          {
            who: "all",
            act: "Bring suit on the bond, and notify the public entity named in it of the action",
            citation: "W.S. 16-6-113, 16-6-115",
            rule: "within one year after the date of final completion the public entity posts",
          },
          null,
          null,
          "the final completion date the public entity posts",
        ),
      ];
    case "AZ":
      return [
        step(
          {
            who: "not-prime",
            act: "Give the contractor the preliminary twenty-day notice",
            citation: "A.R.S. § 34-223(A)(1), § 33-992.01(C), (E)",
            rule: "within 20 days after you first furnish to the jobsite; a later notice covers only what you furnished from 20 days before it on",
          },
          null,
          null,
          "the day you first furnished",
        ),
        step(
          {
            who: "not-prime",
            act: "Give the contractor the ninety-day notice",
            citation: "A.R.S. § 34-223(A)(2)",
            rule: `within 90 days after ${LAST}`,
          },
          L,
          days(90),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the payment bond",
            citation: "A.R.S. § 34-223(B)",
            rule: `within one year after ${LAST}`,
          },
          L,
          addOneYear,
          LAST,
        ),
      ];
    case "FL":
      return [
        step(
          {
            who: "not-prime",
            act: "Serve the contractor written notice that you will look to the bond",
            citation: "Fla. Stat. § 255.05(2)(a)2",
            rule: "before, or within 45 days after, you first furnish",
          },
          null,
          null,
          "the day you first furnished",
        ),
        step(
          {
            who: "not-prime",
            act: "Serve a sworn notice of nonpayment on the contractor, with a copy to the surety",
            citation: "Fla. Stat. § 255.05(2)(a)2",
            rule: `no later than 90 days after ${LAST} (and no earlier than 45 days after you first furnished)`,
          },
          L,
          days(90),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Bring suit against the contractor or the surety",
            citation: "Fla. Stat. § 255.05(10)",
            rule: `within 1 year after ${LAST}`,
          },
          L,
          addOneYear,
          LAST,
        ),
      ];
    case "LA":
      return [
        step(
          {
            who: "all",
            act: "File a sworn statement of the amount due with the public body and record it with the parish recorder of mortgages",
            citation: "La. R.S. 38:2242(B)",
            rule: "after your claim is due and within 45 days after the recordation of the acceptance of the work (or of the notice of default)",
          },
          A,
          days(45),
          ACCEPTED,
        ),
        step(
          {
            who: "not-prime",
            act: "Give the contractor written notice of the amount claimed and who you worked for",
            citation: "La. R.S. 38:2247(A)",
            rule: "within 45 days from the recordation of the notice of acceptance (or of default)",
          },
          A,
          days(45),
          ACCEPTED,
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the payment bond against the surety, the contractor or both",
            citation: "La. R.S. 38:2247(A)",
            rule: "within one year from the registry of acceptance of the work (or of the notice of default)",
          },
          A,
          addOneYear,
          ACCEPTED,
        ),
      ];
    case "MA":
      return [
        step(
          {
            who: "not-prime",
            act: "Give the contractor written notice of your claim",
            citation: "Mass. Gen. Laws ch. 149, § 29, par. 3",
            rule: `within 65 days after ${LAST}`,
          },
          L,
          days(65),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "File a petition in equity to enforce the claim on the bond",
            citation: "Mass. Gen. Laws ch. 149, § 29, par. 2(a)",
            rule: `within one year after ${LAST}`,
          },
          L,
          addOneYear,
          LAST,
        ),
      ];
    case "ID":
      return [
        step(
          {
            who: "not-prime",
            act: "Give the contractor written notice of your claim",
            citation: "Idaho Code § 54-1927",
            rule: `within 90 days from ${LAST}`,
          },
          L,
          days(90),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the payment bond",
            citation: "Idaho Code § 54-1927 (limitation)",
            rule: `within one year from ${LAST} (a sub of the prime: from the day final payment under the subcontract became due)`,
          },
          L,
          addOneYear,
          LAST,
        ),
      ];
    case "CA": {
      // § 9356(a): 30 days after a recorded notice of completion, acceptance or cessation. With the
      // recording date entered, count from it; without, count from acceptance as if one were recorded
      // that day (§ 9204 lets it be recorded on completion), the earliest the period can end.
      const R = d.recordedOn;
      // § 9356(b), § 9560(b): none recorded, and too late for one to be (§ 9204(a)).
      const none = !R && !!A && d.noneRecorded === true;
      const base = R ?? A;
      const spnEnds = none && A ? addDays(A, 90) : base ? addDays(base, 30) : null;
      const RECORDED = "the day the notice of completion was recorded";
      const COMPLETED =
        "completion (the day the public body accepted the work), with no notice of completion recorded";
      const PERIOD = R
        ? "the end of the stop payment notice period (30 days after the recorded notice of completion)"
        : none
          ? "the end of the stop payment notice period (90 days after completion, none recorded)"
          : "the end of the stop payment notice period (30 days after acceptance at the earliest)";
      return [
        step(
          {
            who: "not-prime",
            act: "Give the preliminary notice to the public body and the direct contractor",
            citation: "Cal. Civ. Code §§ 9300, 9304",
            rule: "when you start: a stop payment notice or bond claim covers only work provided within 20 days before it is given and after",
          },
          null,
          null,
          "the day you first furnished",
        ),
        step(
          {
            who: "all",
            act: "Give the public body a stop payment notice",
            citation: "Cal. Civ. Code § 9356",
            rule: R
              ? `within 30 days after ${RECORDED}`
              : none
                ? `within 90 days after ${COMPLETED} (§ 9356(b))`
                : `within 30 days after a notice of completion is recorded, or 90 days after completion if none is; dated from ${ACCEPTED}, the earliest`,
          },
          base,
          days(none ? 90 : 30),
          ACCEPTED,
        ),
        step(
          {
            who: "not-prime",
            act: "If you did not give the preliminary notice, give written notice of your claim to the surety and the bond principal",
            citation: "Cal. Civ. Code § 9560(b), (c)",
            rule: R
              ? `within 15 days after ${RECORDED}`
              : none
                ? `within 75 days after ${COMPLETED} (§ 9560(b))`
                : `within 15 days after a notice of completion is recorded, or 75 days after completion if none is; dated from ${ACCEPTED}, the earliest`,
          },
          base,
          days(none ? 75 : 15),
          ACCEPTED,
        ),
        step(
          {
            who: "all",
            act: "Sue the public body and the direct contractor to enforce the stop payment notice",
            citation: "Cal. Civ. Code § 9502(a), (b)",
            rule: "at least 10 days after giving the notice, and not later than 90 days after the stop payment notice period ends",
          },
          spnEnds,
          days(90),
          PERIOD,
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the payment bond",
            citation: "Cal. Civ. Code § 9558",
            rule: "any time after you stop providing work, and not later than six months after the stop payment notice period ends",
          },
          spnEnds,
          (iso) => addMonths(iso, 6),
          PERIOD,
        ),
      ];
    }
    case "CO": {
      const SETTLED = "the final settlement date the public body publishes";
      return [
        step(
          {
            who: "all",
            act: "File a verified statement of the amount due with the public body that awarded the contract",
            citation: "C.R.S. § 38-26-107(1)",
            rule: "at any time up to and including the time of final settlement",
          },
          null,
          null,
          SETTLED,
        ),
        step(
          {
            who: "all",
            act: "Bring suit against the surety on the bond, and file a notice of lis pendens with the public body",
            citation: "C.R.S. § 38-26-107(2), (3)",
            rule: "within 90 days following the date fixed for final settlement as published",
          },
          null,
          null,
          SETTLED,
        ),
      ];
    }
    case "IA":
      return [
        step(
          {
            who: "not-prime",
            act: "Give the principal contractor a one-time written notice of your name, mailing address and telephone number and the subcontractor you work for",
            citation: "Iowa Code § 573.15(1)",
            rule: "within 30 days of first performing labor or furnishing material",
          },
          null,
          null,
          "your first day of labor or material",
        ),
        step(
          {
            who: "all",
            act: "File an itemized, sworn, written statement of your claim with the officer or board that let the contract",
            citation: "Iowa Code § 573.10(1)",
            rule: "before the end of the 30 days immediately following completion and final acceptance of the improvement",
          },
          A,
          days(30),
          ACCEPTED,
        ),
        step(
          {
            who: "all",
            act: "Bring an action in equity to adjudicate the retained fund or enforce the bond",
            citation: "Iowa Code § 573.16(1)",
            rule: "after 30 and not later than 60 days following completion and final acceptance of the improvement",
          },
          A,
          days(60),
          ACCEPTED,
        ),
      ];
    case "ME":
      return [
        step(
          {
            who: "not-prime",
            act: "Give the contractor written notice of your claim",
            citation: "14 M.R.S. § 871(4)",
            rule: `within 90 days from ${LAST}`,
          },
          L,
          days(90),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the payment bond",
            citation: "14 M.R.S. § 871(4)",
            rule: `not after one year from ${LAST}`,
          },
          L,
          addOneYear,
          LAST,
        ),
      ];
    case "NJ":
      return [
        step(
          {
            who: "not-prime",
            act: "Give the prime written notice that you are a beneficiary of the payment bond",
            citation: "N.J.S.A. 2A:44-145 (notice before work)",
            rule: "before you start any work; rights run only from the day it is given",
          },
          null,
          null,
          "the day you start work, which this notice must come before",
        ),
        step(
          {
            who: "all",
            act: "Send the sureties and the contractor a statement of the amount due",
            citation: "N.J.S.A. 2A:44-145",
            rule: `within one year from ${LAST}, early enough that 90 days pass before the suit limit`,
          },
          L,
          addOneYear,
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the payment bond",
            citation: "N.J.S.A. 2A:44-146",
            rule: `not before 90 days after the statement of the amount due, and within one year from ${LAST}`,
          },
          L,
          addOneYear,
          LAST,
        ),
      ];
    case "PA":
      return [
        step(
          {
            who: "not-prime",
            act: "Give the prime written notice of your claim",
            citation: "Act 385 \u00a7 4(b); 62 Pa.C.S. \u00a7 903(d)(2)",
            rule: `within 90 days from ${LAST}`,
          },
          L,
          days(90),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the payment bond",
            citation: "42 Pa.C.S. \u00a7 5523(3)",
            rule: "within one year; the statute does not say from which day",
          },
          null,
          null,
          "the day the claim accrued, which the statute does not name (count from your last day to be safe)",
        ),
      ];
    case "MD":
      return [
        step(
          {
            who: "not-prime",
            act: "Give the contractor written notice of your claim",
            citation: "Md. Code, State Fin. & Proc. § 17-108(b)",
            rule: `within 90 days after ${LAST}`,
          },
          L,
          days(90),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the payment bond",
            citation: "Md. Code, State Fin. & Proc. § 17-109(b)",
            rule: "within 1 year after the public body finally accepts the work",
          },
          A,
          addOneYear,
          ACCEPTED,
        ),
      ];
    case "MO":
      return [
        step(
          {
            who: "not-prime",
            act: "Remote material suppliers: give the contractor written notice that you have not been paid",
            citation: "Mo. Rev. Stat. § 107.170.2",
            rule: `within ninety days of ${LAST}`,
          },
          L,
          days(90),
          LAST,
        ),
      ];
    case "MI":
      return [
        step(
          {
            who: "not-prime",
            act: "Serve the principal contractor a notice of what you furnish, for whom, and where",
            citation: "MCL 129.207(a)",
            rule: "within 30 days after you first furnished",
          },
          null,
          null,
          "the day you first furnished",
        ),
        step(
          {
            who: "not-prime",
            act: "Give the principal contractor and the governmental unit written notice of your claim",
            citation: "MCL 129.207(b)",
            rule: `within 90 days from ${LAST}`,
          },
          L,
          days(90),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the payment bond",
            citation: "MCL 129.209",
            rule: "within one year from the day final payment was made to the principal contractor",
          },
          null,
          null,
          "the day the public body made final payment to the prime",
        ),
      ];
    case "MN":
      return [
        step(
          {
            who: "all",
            act: "Serve the surety and the contractor a written notice of claim on the payment bond",
            citation: "Minn. Stat. § 574.31, subd. 2(a)",
            rule: `within 120 days after ${LAST}`,
          },
          L,
          days(120),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Bring suit against the surety on the bond",
            citation: "Minn. Stat. § 574.31, subd. 2(c)",
            rule: `within one year from ${LAST}`,
          },
          L,
          addOneYear,
          LAST,
        ),
      ];
    case "NV":
      return [
        step(
          {
            who: "not-prime",
            act: "Serve the contractor a notice of what you furnish, for whom, and where",
            citation: "NRS 339.035(2)(a)",
            rule: "within 30 days after you first furnished",
          },
          null,
          null,
          "the day you first furnished",
        ),
        step(
          {
            who: "not-prime",
            act: "Give the contractor written notice of your claim",
            citation: "NRS 339.035(2)(b)",
            rule: `within 90 days from ${LAST}`,
          },
          L,
          days(90),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the payment bond",
            citation: "NRS 339.055(2)",
            rule: `within one year from ${LAST}`,
          },
          L,
          addOneYear,
          LAST,
        ),
      ];
    case "OR":
      return [
        step(
          {
            who: "all",
            act: "Give the contractor and the contracting agency written notice of claim",
            citation: "ORS 279C.600(1)(b), 279C.605(1)",
            rule: `no later than 180 days after ${LAST}`,
          },
          L,
          days(180),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the payment bond",
            citation: "ORS 279C.610(3)",
            rule: `no later than two years after ${LAST}`,
          },
          L,
          (from) => addOneYear(addOneYear(from)),
          LAST,
        ),
      ];
    case "NC":
      return [
        step(
          {
            who: "not-prime",
            act: "Serve the contractor a notice of public subcontract (needed for the part of a claim over $20,000)",
            citation: "N.C. Gen. Stat. § 44A-27(b), (d), (e)",
            rule: "as early as you can: that part of the claim reaches back only 75 days before it is served",
          },
          null,
          null,
          "the day you first furnished",
        ),
        step(
          {
            who: "not-prime",
            act: "Give the contractor written notice of claim on the payment bond",
            citation: "N.C. Gen. Stat. § 44A-27(b)",
            rule: `within 120 days from ${LAST}`,
          },
          L,
          days(120),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the payment bond",
            citation: "N.C. Gen. Stat. § 44A-28(b)",
            rule: `one year from ${LAST} (or from final settlement with the contractor, if later)`,
          },
          L,
          addOneYear,
          LAST,
        ),
      ];
    case "NY":
      return [
        step(
          {
            who: "not-prime",
            act: "Give the contractor written notice of your claim",
            citation: "N.Y. State Fin. Law § 137(3)",
            rule: `within 120 days from ${LAST}`,
          },
          L,
          days(120),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the payment bond",
            citation: "N.Y. State Fin. Law § 137(4)(b)",
            rule: "within one year from the day the public improvement was completed and accepted by the public owner",
          },
          A,
          addOneYear,
          ACCEPTED,
        ),
      ];
    case "OH":
      return [
        step(
          {
            who: "not-prime",
            act: "Serve the principal contractor a notice of furnishing (labor or materials over $30,000)",
            citation: "Ohio Rev. Code § 153.56(C), § 1311.261",
            rule: "when you start: recovery reaches back only 21 days before it is served",
          },
          null,
          null,
          "the day you first furnished",
        ),
        step(
          {
            who: "all",
            act: "Furnish the sureties a statement of the amount due",
            citation: "Ohio Rev. Code § 153.56(A)",
            rule: "not later than 90 days after the contract's completion and the public improvement's acceptance",
          },
          A,
          days(90),
          ACCEPTED,
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the bond",
            citation: "Ohio Rev. Code § 153.56(B)",
            rule: "not later than one year from the public improvement's acceptance",
          },
          A,
          addOneYear,
          ACCEPTED,
        ),
      ];
    case "TX":
      return [
        step(
          {
            who: "not-prime",
            act: "Mail the prime contractor written notice of the unpaid claim",
            citation: "Tex. Gov't Code § 2253.047(c)",
            rule: `the 15th day of the 2nd month after the month of ${LAST}`,
          },
          L,
          (from) => day15MonthsAfter(from, 2),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Mail the prime contractor and the surety notice of the claim with a sworn statement of account",
            citation: "Tex. Gov't Code § 2253.041",
            rule: `the 15th day of the 3rd month after the month of ${LAST}`,
          },
          L,
          (from) => day15MonthsAfter(from, 3),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Mail the prime contractor and the surety notice of a retainage claim",
            citation: "Tex. Gov't Code § 2253.046",
            rule: "on or before the 90th day after final completion of the public work contract (not needed if a prior claim included it); PayApps counts from your last day or the acceptance, whichever is earlier, since the contract cannot be finally completed before your own work ends and acceptance can come after completion",
          },
          [L, A].filter((x): x is string => x !== null).sort()[0] ?? null,
          days(90),
          "the day the public work contract was finally completed",
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the payment bond",
            citation: "Tex. Gov't Code § 2253.078(b)",
            rule: "before the first anniversary of the day the notice of claim was mailed",
          },
          null,
          null,
          "the day you mail the notice",
        ),
      ];
    case "UT":
      return [
        step(
          {
            who: "all",
            act: "File a preliminary notice with the State Construction Registry",
            citation: "Utah Code § 38-1b-202(1)",
            rule: "by the later of 20 days after you start work and 20 days after the notice of commencement is filed",
          },
          null,
          null,
          "the day you started work",
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the payment bond",
            citation: "Utah Code § 63G-6a-1103(4)(c)",
            rule: `within one year after ${LAST}`,
          },
          L,
          addOneYear,
          LAST,
        ),
      ];
    case "DE":
      return [
        step(
          {
            who: "all",
            act: "Bring suit on the payment bond in the agency's name",
            citation: "29 Del. C. § 6962(d)(9)d",
            rule: "within 3 years after the last work was done on the contract (1 year after the contractor ceased work, if the bond provides it)",
          },
          null,
          null,
          "the last day of work on the prime contract",
        ),
      ];
    case "KS":
      return [
        step(
          {
            who: "all",
            act: "Bring suit on the bond",
            citation: "K.S.A. 60-1111(b)",
            rule: "no later than six months from the completion of the public improvement",
          },
          null,
          null,
          "the day the public improvement was completed",
        ),
      ];
    case "NE":
      return [
        step(
          {
            who: "not-prime",
            act: "Give the contractor written notice of your claim",
            citation: "Neb. Rev. Stat. § 52-118.01",
            rule: `within four months from ${LAST}`,
          },
          L,
          (from) => addMonths(from, 4),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the payment bond",
            citation: "Neb. Rev. Stat. § 52-118.02",
            rule: "within one year after the date of final settlement of the principal contract",
          },
          null,
          null,
          "the final settlement of the prime contract",
        ),
      ];
    case "RI":
      return [
        step(
          {
            who: "not-prime",
            act: "Give the contractor written notice of your claim",
            citation: "R.I. Gen. Laws § 37-12-2",
            rule: `within 90 days from ${LAST}`,
          },
          L,
          days(90),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the payment bond",
            citation: "R.I. Gen. Laws § 37-12-5",
            rule: `within two years after ${LAST} (or the bond's limit, if longer)`,
          },
          L,
          (from) => addOneYear(addOneYear(from)),
          LAST,
        ),
      ];
    case "MT":
      return [
        step(
          {
            who: "not-prime",
            act: "Give the contractor a notice of a right of action on the security (material suppliers to a sub)",
            citation: "Mont. Code Ann. § 18-2-206",
            rule: "not later than 30 days after your first delivery to the subcontractor, personally or by certified mail",
          },
          null,
          null,
          "the day you first furnished",
        ),
        step(
          {
            who: "all",
            act: "File a written notice of your claim with the public body",
            citation: "Mont. Code Ann. § 18-2-204",
            rule: "within 90 days after completion of the contract with the public body's acceptance of the work",
          },
          A,
          days(90),
          ACCEPTED,
        ),
      ];
    case "ND":
      return [
        step(
          {
            who: "not-prime",
            act: "Give the contractor written notice of your claim",
            citation: "N.D. Cent. Code § 48-01.2-11",
            rule: `within 90 days from ${LAST}, by registered mail`,
          },
          L,
          days(90),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the bond",
            citation: "N.D. Cent. Code § 48-01.2-12",
            rule: "within one year after completion and acceptance of the project",
          },
          A,
          addOneYear,
          ACCEPTED,
        ),
      ];
    case "SC":
      return [
        step(
          {
            who: "not-prime",
            act: "Give the contractor written notice of the amount unpaid and who you worked for",
            citation: "S.C. Code § 11-35-3030(2)(c)",
            rule: `within 90 days from ${LAST}`,
          },
          L,
          days(90),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the payment bond",
            citation: "S.C. Code § 11-35-3030(2)(d)",
            rule: `within one year after ${LAST}`,
          },
          L,
          addOneYear,
          LAST,
        ),
      ];
    case "SD":
      return [
        step(
          {
            who: "all",
            act: "Bring suit on the bond in the public body's name, after asking it for a certified copy",
            citation: "S.D. Codified Laws § 5-21-6",
            rule: "not before six months after complete performance and final settlement of the contract, and within one year after that",
          },
          null,
          null,
          "the final settlement of the prime contract",
        ),
      ];
    case "MS":
      return [
        step(
          {
            who: "not-prime",
            act: "Give the contractor written notice of your claim, in person or by certified mail, return receipt requested",
            citation: "Miss. Code Ann. § 31-5-51(3)",
            rule: `within 90 days from ${LAST}`,
          },
          L,
          days(90),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the payment bond",
            citation: "Miss. Code Ann. § 31-5-53(b)",
            rule: `within one year after ${LAST}`,
          },
          L,
          addOneYear,
          LAST,
        ),
      ];
    case "AR":
      return [
        step(
          {
            who: "not-prime",
            act: "Give the contractor and its surety written notice of your claim, with third-party proof of delivery",
            citation: "Ark. Code Ann. § 18-44-508(d)",
            rule: `within 90 days after ${LAST}`,
          },
          L,
          days(90),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the payment bond against the surety, in Arkansas",
            citation: "Ark. Code Ann. § 18-44-508(b)",
            rule: "within one year from the final payment on the prime contract or the day the prime contractor stops work, whichever comes first",
          },
          null,
          null,
          "the final payment on the prime contract or the day the prime contractor stops work, whichever comes first",
        ),
      ];
    case "NM":
      return [
        step(
          {
            who: "not-prime",
            act: "Give the contractor written notice of your claim by registered mail",
            citation: "NMSA 1978, § 13-4-19(B)",
            rule: `within 90 days from ${LAST}`,
          },
          L,
          days(90),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the payment bond in the name of the state, in the district court, and notify the public body named in the bond",
            citation: "NMSA 1978, § 13-4-19(D)",
            rule: "within one year after the date of final settlement of the contract",
          },
          null,
          null,
          "the final settlement of the prime contract",
        ),
      ];
    case "CT":
      return [
        step(
          {
            who: "all",
            act: "Serve a notice of claim on the surety, with a copy to the contractor named as principal in the bond, by registered or certified mail",
            citation: "C.G.S. \u00a7 49-42(a)(1)",
            rule: `not later than 180 days after ${LAST} (retainage: 180 days after its payment date)`,
          },
          L,
          days(180),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "If the surety denies the claim, bring suit on the payment bond in the Superior Court for the judicial district where the contract was to be performed",
            citation: "C.G.S. \u00a7 49-42(b)",
            rule: `within one year after ${LAST} (a suit only for retainage: one year after the retainage was due)`,
          },
          L,
          addOneYear,
          LAST,
        ),
      ];
    case "HI":
      return [
        step(
          {
            who: "all",
            act: "Give the contractor and the surety written notice of your claim by registered or certified mail",
            citation: "HRS § 103D-324(d)",
            rule: `within 90 days from ${LAST}`,
          },
          L,
          days(90),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the payment bond in the circuit court where the project is",
            citation: "HRS § 103D-324(e)",
            rule: `within one year after the last labor or material on the contract (dated from ${LAST}, never later)`,
          },
          L,
          addOneYear,
          LAST,
        ),
      ];
    case "VA":
      return [
        step(
          {
            who: "not-prime",
            act: "Give the contractor written notice of your claim",
            citation: "Va. Code § 2.2-4341(B)",
            rule: `within 90 days from ${LAST}`,
          },
          L,
          days(90),
          LAST,
        ),
        step(
          {
            who: "all",
            act: "Bring suit on the payment bond",
            citation: "Va. Code § 2.2-4341(C)",
            rule: `within one year after ${LAST}`,
          },
          L,
          addOneYear,
          LAST,
        ),
      ];
    case "WA":
      return [
        step(
          {
            who: "not-prime",
            act: "Material suppliers to a subcontractor: notify the contractor that you have started to deliver and will hold its bond",
            citation: "RCW 39.08.065",
            rule: "not later than 10 days after your first delivery",
          },
          null,
          null,
          "the day of your first delivery",
        ),
        step(
          {
            who: "all",
            act: "File a notice of claim with the public body",
            citation: "RCW 39.08.030(1)",
            rule: "within 30 days after completion of the contract with acceptance of the work by the public body",
          },
          A,
          days(30),
          ACCEPTED,
        ),
      ];
    default:
      return [];
  }
}

export type StateBondCheck =
  | { kind: "unsupported"; state: string }
  | {
      kind: "checked";
      state: string;
      rule: StateBondRule;
      /** The steps that apply to this company's tier, in the statute's order. */
      steps: BondClaimStep[];
      /** The dated steps, earliest first (the next one to act on leads). */
      dated: BondClaimStep[];
      notes: string[];
    };

/**
 * The payment bond claim steps on a state or local public job. `tier` is who the company
 * contracted with (the same field as the Miller Act's); null shows the notices, the safe side.
 */
export function stateBondClaim(
  state: string | null | undefined,
  raw: {
    tier: MillerTier | null;
    lastFurnishedOn: string | null;
    acceptedOn: string | null;
    /** A recorded notice of completion, acceptance or cessation; only California counts from it. */
    completionRecordedOn?: string | null;
    /**
     * California: the contractor checked that no notice of completion was recorded. It changes the
     * dates only once 15 days after acceptance have passed (§ 9204(a)), counted against `today`.
     */
    noNoticeRecorded?: boolean;
    /** Today (YYYY-MM-DD), for the § 9204(a) window; without it the mark changes no date. */
    today?: string | null;
    /** The day the lien statement was filed with the county clerk; only Kentucky counts from it. */
    lienFiledOn?: string | null;
  },
): StateBondCheck | null {
  // A stored date that is not a calendar day (the API checked only the shape before 2026-11-27) is
  // read as not entered, as lienDeadline does: 2026-13-01 threw in the date math and took the cash
  // page down, and 2026-02-30 rolled over to 2 March, a day nobody entered.
  const date = (d: string | null | undefined) => (isCalendarDay(d) ? d : null);
  const input = {
    ...raw,
    lastFurnishedOn: date(raw.lastFurnishedOn),
    acceptedOn: date(raw.acceptedOn),
    completionRecordedOn: date(raw.completionRecordedOn),
    today: date(raw.today),
    lienFiledOn: date(raw.lienFiledOn),
  };
  const s = state?.trim().toUpperCase();
  if (!s) return null;
  const rule = STATE_BOND_RULES[s];
  if (!rule) return { kind: "unsupported", state: s };
  const recordedOn = s === "CA" ? (input.completionRecordedOn ?? null) : null;
  // § 9204(a): a notice of completion may be recorded on or within 15 days after completion. Until
  // that window closes one may still be, so the earlier dates stand even with the mark.
  const marked = s === "CA" && !recordedOn && input.noNoticeRecorded === true;
  const recordableUntil = marked && input.acceptedOn ? addDays(input.acceptedOn, 15) : null;
  const windowClosed = !!(recordableUntil && input.today && input.today > recordableUntil);
  const all = stateBondSteps(s, {
    lastOn: input.lastFurnishedOn,
    acceptedOn: input.acceptedOn,
    recordedOn,
    noneRecorded: windowClosed,
    filedOn: s === "KY" ? (input.lienFiledOn ?? null) : null,
  });
  const steps = input.tier === "first" ? all.filter((x) => x.who === "all") : all;
  const dated = steps
    .filter((x) => x.dueOn !== null)
    .sort((a, b) => (a.dueOn as string).localeCompare(b.dueOn as string));
  const notes = [...rule.notes];
  if (marked && windowClosed) {
    notes.unshift(
      `You marked that no notice of completion was recorded, and the 15 days after acceptance in which the public body may record one ended ${recordableUntil} (§ 9204(a)), so PayApps counts the stop payment notice to 90 days after completion (§ 9356(b)) and the late notice to the surety to 75 days (§ 9560(b)). Completion is the earlier of acceptance and 60 days in a row with no labor on the project (§ 9200): if work stopped that long before acceptance, the dates run from then, so enter that day as the acceptance date. Check with the county recorder before relying on the later dates.`,
    );
  } else if (marked && recordableUntil) {
    notes.unshift(
      `You marked that no notice of completion was recorded. The public body may still record one through ${recordableUntil}, 15 days after completion (§ 9204(a)), so PayApps keeps the earlier dates until that day has passed; after it, with none recorded, the stop payment notice runs to 90 days after completion (§ 9356(b)) and the late notice to the surety to 75 days (§ 9560(b)).`,
    );
  }
  if (input.tier === null) {
    notes.unshift(
      "Who did you contract with? The notices marked for those not in contract with the prime apply only if you contracted with a subcontractor; PayApps shows them until you say, since sending them never hurts.",
    );
  }
  const remoteWords = rule.anyTier ?? rule.remoteTier;
  if (input.tier === "remote" && remoteWords) {
    notes.unshift(remoteWords);
  } else if (input.tier === "remote") {
    notes.unshift(
      `${rule.name}'s statute names claimants who contracted with the prime or with a subcontractor. Whether one further down the chain is covered turns on how the state reads "subcontractor": PayApps shows the subcontractor's steps, and a construction attorney can say if the bond reaches you.`,
    );
  }
  return { kind: "checked", state: s, rule, steps, dated, notes };
}
