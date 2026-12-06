// Core arithmetic for the final-paycheck-deadline calculator. No network
// calls: this applies published state final-pay-timing statutes to the
// separation date the user supplies. It is NOT a full wage-and-hour
// determination -- see README "What this does not cover".
//
// Verified 2026-09-25 via WebSearch, cross-checking each state against at
// least two independent sources (a state agency page or statute citation
// plus a payroll-compliance or employment-law explainer):
//
//   - California: fired/laid-off employees must be paid the SAME DAY. A
//     voluntary quit with at least 72 hours' notice is also due on the last
//     day worked; a quit WITHOUT 72 hours' notice is due within 3 CALENDAR
//     DAYS. Accrued unused vacation is treated as wages and must be paid
//     out -- no use-it-or-lose-it forfeiture (Cal. Lab. Code §§ 201-203;
//     Suastez v. Plough).
//   - Colorado: fired/laid-off employees must be paid IMMEDIATELY, at the
//     time of separation. A voluntary quit is due on the next regular
//     payday. Accrued vacation is wages and cannot be forfeited (Colo. Rev.
//     Stat. § 8-4-109).
//   - Massachusetts: fired/laid-off employees must be paid IN FULL ON THE
//     DAY OF DISCHARGE. A voluntary quit is due on the next regular payday
//     (or the following Saturday if there is none). Accrued vacation is
//     wages under the Wage Act (Mass. Gen. Laws ch. 149, § 148).
//   - Montana: the default for a fired/laid-off employee is IMMEDIATE
//     payment (within 4 hours or by the end of the business day), but a
//     written employer policy may extend that to the next regular payday
//     or 15 CALENDAR DAYS, whichever is sooner -- so the applicable
//     deadline is the earlier of those. A voluntary quit is due on the next
//     payday or within 15 days, whichever is sooner. Accrued vacation is
//     treated as wages, with no use-it-or-lose-it forfeiture (Mont. Code
//     Ann. § 39-3-205; ARM 24.16.7521).
//   - Illinois: both a firing/layoff and a voluntary quit are due at
//     separation if possible, and no later than the NEXT REGULARLY
//     SCHEDULED PAYDAY. Accrued vacation must be paid out regardless of
//     employer policy -- one of the few states requiring this no matter
//     what the handbook says (820 ILCS 115/5).
//   - Minnesota: a fired/laid-off employee's wages become due upon a
//     written DEMAND, and the employer then has 24 HOURS from that demand
//     to pay before being in default; without a demand, wages are due on
//     the next regularly scheduled payday. A voluntary quit is due on the
//     next regular payday. Vacation payout is governed by employer policy,
//     not a state mandate (Minn. Stat. §§ 181.13-181.14).
//   - Arizona: a fired/laid-off employee must be paid within 7 WORKING DAYS
//     or by the next regular payday, whichever is SOONER. A voluntary quit
//     is due on the next regular payday. Vacation payout is governed by
//     employer policy (Ariz. Rev. Stat. § 23-353).
//   - Texas: a fired/laid-off employee must be paid within 6 CALENDAR DAYS.
//     A voluntary quit is due on the next regularly scheduled payday.
//     Vacation payout is governed by employer policy/contract, not a state
//     mandate (Tex. Lab. Code § 61.014).
//   - New York: both a firing/layoff and a voluntary quit are due on the
//     next regular payday -- New York sets no shorter deadline for either.
//     Vacation payout is governed entirely by employer policy or contract
//     (N.Y. Lab. Law § 191).
//   - Washington: both a firing/layoff and a voluntary quit are due on or
//     before the next regularly scheduled payday -- unlike California,
//     Colorado, or Massachusetts, Washington sets no same-day requirement.
//     Vacation payout is governed by employer policy (Wash. Rev. Code
//     § 49.48.010).
//   - Nevada: a fired/laid-off employee must be paid IMMEDIATELY (or the
//     next business day if the deadline falls when the business is
//     normally closed). A voluntary quit is due on the EARLIER of the next
//     regular payday or 7 CALENDAR DAYS after resignation. Vacation payout
//     is governed by employer policy (Nev. Rev. Stat. §§ 608.020-608.030).
//   - Oregon, Connecticut, Hawaii, DC, Utah, Vermont, New Hampshire,
//     Nebraska, Louisiana and North Dakota: added 2026-12-02, each checked
//     against the statute or the state labor department's summary; the
//     citation sits on each STATE_RULES entry. Business days skip weekends
//     only, not holidays, so a deadline next to a holiday is a day early.
//   - Every other state: NOT MODELLED. This module does not encode its
//     statute; the fallback below is not a finding that none exists. The FLSA sets no deadline of its own,
//     and the general practice most sources describe for a state with no
//     specific statute is the next regularly scheduled payday. Vacation
//     payout is governed by employer policy/contract everywhere a state
//     does not require it -- this tool flags only the states above as
//     requiring it.
//
// This module does not verify which state's law actually governs a given
// employee (usually the state where the work was performed, which can
// differ from where the employer is headquartered), does not model city or
// county ordinances that can be stricter than state law, and does not model
// any state's separate rules for commissions, bonuses, or final expense
// reimbursement. See README "What this does not cover".

export const STATE_RULES = {
  CA: {
    name: "California",
    citation: "Cal. Lab. Code §§ 201-203",
    involuntary: { type: "same_day" },
    voluntaryNoticeGiven: { type: "same_day" },
    voluntaryNoNotice: { type: "calendar_days", days: 3 },
    ptoPayout: "required",
    ptoNoForfeit: "Cal. Lab. Code § 227.3",
  },
  CO: {
    name: "Colorado",
    citation: "Colo. Rev. Stat. § 8-4-109",
    involuntary: { type: "same_day" },
    voluntary: { type: "next_payday" },
    ptoPayout: "required",
    ptoNoForfeit: "Colo. Rev. Stat. § 8-4-101(14)(a)(III); Nieto v. Clark's Market (Colo. 2021)",
  },
  MA: {
    name: "Massachusetts",
    citation: "Mass. Gen. Laws ch. 149, § 148",
    involuntary: { type: "same_day" },
    voluntary: { type: "next_payday", note: "or the following Saturday if there is no regular payday" },
    ptoPayout: "required",
  },
  MT: {
    name: "Montana",
    citation: "Mont. Code Ann. § 39-3-205; ARM 24.16.7521",
    involuntary: {
      type: "earlier_of",
      options: [{ type: "same_day" }, { type: "next_payday" }, { type: "calendar_days", days: 15 }],
      note: "immediate by default; a written employer policy may extend this to the next payday or 15 days, whichever is sooner",
    },
    voluntary: {
      type: "earlier_of",
      options: [{ type: "next_payday" }, { type: "calendar_days", days: 15 }],
    },
    ptoPayout: "required",
  },
  IL: {
    name: "Illinois",
    citation: "820 ILCS 115/5",
    involuntary: { type: "next_payday", note: "at separation if possible, no later than the next regularly scheduled payday" },
    voluntary: { type: "next_payday", note: "at separation if possible, no later than the next regularly scheduled payday" },
    ptoPayout: "required",
  },
  MN: {
    name: "Minnesota",
    citation: "Minn. Stat. §§ 181.13-181.14",
    involuntaryDemand: { type: "hours_from_demand", hours: 24 },
    involuntaryNoDemand: { type: "next_payday" },
    voluntary: { type: "next_payday" },
    ptoPayout: "policy",
  },
  AZ: {
    name: "Arizona",
    citation: "Ariz. Rev. Stat. § 23-353",
    involuntary: {
      type: "earlier_of",
      options: [{ type: "business_days", days: 7 }, { type: "next_payday" }],
    },
    voluntary: { type: "next_payday" },
    ptoPayout: "policy",
  },
  TX: {
    name: "Texas",
    citation: "Tex. Lab. Code § 61.014",
    involuntary: { type: "calendar_days", days: 6 },
    voluntary: { type: "next_payday" },
    ptoPayout: "policy",
  },
  NY: {
    name: "New York",
    citation: "N.Y. Lab. Law § 191",
    involuntary: { type: "next_payday" },
    voluntary: { type: "next_payday" },
    ptoPayout: "policy",
  },
  WA: {
    name: "Washington",
    citation: "Wash. Rev. Code § 49.48.010",
    involuntary: { type: "next_payday" },
    voluntary: { type: "next_payday" },
    ptoPayout: "policy",
  },
  NV: {
    name: "Nevada",
    citation: "Nev. Rev. Stat. §§ 608.020-608.030",
    involuntary: { type: "same_day", note: "or the next business day if the deadline falls when the business is normally closed" },
    voluntary: {
      type: "earlier_of",
      options: [{ type: "next_payday" }, { type: "calendar_days", days: 7 }],
    },
    ptoPayout: "policy",
  },
  // Added 2026-12-02 (quality audit 2026-11-30, defect 0): states whose
  // discharge deadline is earlier than the next payday, previously only a
  // warning on the "Other" fallback. Each checked against the statute text
  // or the state labor department's own summary.
  OR: {
    name: "Oregon",
    citation: "ORS 652.140; OAR 839-001-0420",
    involuntary: { type: "business_days", days: 1, note: "by the end of the first business day after a discharge" },
    voluntaryNoticeGiven: { type: "same_day", note: "the last day worked, or the next business day if that is a weekend or holiday" },
    voluntaryNoNotice: {
      type: "earlier_of",
      options: [{ type: "business_days", days: 5 }, { type: "next_payday" }],
    },
    notice: {
      question: "Did the employee give at least 48 hours' notice (excluding weekends and holidays) before quitting?",
      given: "quit with at least 48 hours' notice",
      notGiven: "quit without 48 hours' notice",
    },
    ptoPayout: "policy",
  },
  CT: {
    name: "Connecticut",
    citation: "Conn. Gen. Stat. § 31-71c",
    involuntary: { type: "business_days", days: 1, note: "the business day after a discharge" },
    voluntary: { type: "next_payday" },
    ptoPayout: "policy",
  },
  HI: {
    name: "Hawaii",
    citation: "Haw. Rev. Stat. § 388-3",
    involuntary: { type: "same_day", note: "at the time of discharge; the next working day only if conditions make immediate payment impossible" },
    voluntaryNoticeGiven: { type: "same_day" },
    voluntaryNoNotice: { type: "next_payday" },
    notice: {
      question: "Did the employee give at least one pay period's notice before quitting?",
      given: "quit with at least one pay period's notice",
      notGiven: "quit without a full pay period's notice",
    },
    ptoPayout: "policy",
  },
  DC: {
    name: "District of Columbia",
    citation: "D.C. Code § 32-1303",
    involuntary: { type: "business_days", days: 1, note: "the working day after a discharge; up to 4 days where the job requires an accounting of the employer's money or property" },
    voluntary: {
      type: "earlier_of",
      options: [{ type: "next_payday" }, { type: "calendar_days", days: 7 }],
    },
    ptoPayout: "policy",
  },
  UT: {
    name: "Utah",
    citation: "Utah Code § 34-28-5",
    involuntary: { type: "calendar_days", days: 1, note: "within 24 hours of the separation" },
    voluntary: { type: "next_payday" },
    ptoPayout: "policy",
  },
  VT: {
    name: "Vermont",
    citation: "21 V.S.A. § 342",
    involuntary: { type: "calendar_days", days: 3, note: "within 72 hours of a discharge" },
    voluntary: { type: "next_payday", note: "or the following Friday if there is no regular payday" },
    ptoPayout: "policy",
  },
  NH: {
    name: "New Hampshire",
    citation: "N.H. Rev. Stat. § 275:44",
    involuntary: { type: "calendar_days", days: 3, note: "within 72 hours of a discharge; a layoff is due by the next regular payday, so this is the earlier, discharge date" },
    voluntaryNoticeGiven: { type: "calendar_days", days: 3 },
    voluntaryNoNotice: { type: "next_payday" },
    notice: {
      question: "Did the employee give at least one pay period's notice before quitting?",
      given: "quit with at least one pay period's notice",
      notGiven: "quit without a full pay period's notice",
    },
    ptoPayout: "policy",
  },
  // States that require accrued vacation to be paid at separation
  // (quality audit 2026-11-30, defect 1), now with their own timing rules.
  NE: {
    name: "Nebraska",
    citation: "Neb. Rev. Stat. §§ 48-1229, 48-1230",
    involuntary: { type: "earlier_of", options: [{ type: "next_payday" }, { type: "calendar_days", days: 14 }] },
    voluntary: { type: "earlier_of", options: [{ type: "next_payday" }, { type: "calendar_days", days: 14 }] },
    ptoPayout: "required",
  },
  LA: {
    name: "Louisiana",
    citation: "La. R.S. 23:631",
    involuntary: { type: "earlier_of", options: [{ type: "next_payday" }, { type: "calendar_days", days: 15 }] },
    voluntary: { type: "earlier_of", options: [{ type: "next_payday" }, { type: "calendar_days", days: 15 }] },
    ptoPayout: "required",
  },
  ND: {
    name: "North Dakota",
    citation: "N.D.C.C. §§ 34-14-03, 34-14-09.2",
    involuntary: { type: "next_payday" },
    voluntary: { type: "next_payday" },
    ptoPayout: "required",
  },
};

const NOTICE_CA = {
  question: "Did you give your employer at least 72 hours' notice before quitting?",
  given: "quit with at least 72 hours' notice",
  notGiven: "quit without 72 hours' notice",
};

/** The notice question for a state whose quit deadline depends on notice, else null. */
export function noticeQuestion(state) {
  const info = STATE_RULES[state];
  if (!info || !info.voluntaryNoticeGiven) return null;
  return (info.notice || NOTICE_CA).question;
}

export const GENERAL_DEFAULT = {
  name: "Other / not listed (general rule)",
  citation: "Not modelled: this state's own final-pay statute is not encoded here, and several unlisted states set an earlier deadline than the next payday. The FLSA sets no deadline of its own.",
  involuntary: { type: "next_payday" },
  voluntary: { type: "next_payday" },
  ptoPayout: "policy",
};

// Unlisted states whose discharge deadline is earlier than the next payday.
// Shown as a warning on the "Other" rule so the fallback date is never read
// as the law for them (quality audit 2026-11-30, defect 1).
export const STRICTER_UNLISTED = [
  "Alaska: within 3 working days of a discharge (Alaska Stat. § 23.05.140)",
  "Missouri: on the day of discharge (Mo. Rev. Stat. § 290.110)",
  "New Mexico: within 5 days of a discharge (N.M. Stat. § 50-4-4)",
  "Idaho: the next payday or 10 days (excluding weekends and holidays), whichever is first, or 48 hours after a written request (Idaho Code § 45-606)",
];

// Unlisted states that require accrued vacation to be paid at separation.
// Nebraska, Louisiana and North Dakota are now modelled (STATE_RULES); none
// other is known to this module, so the "Other" finding says so plainly.
export const PTO_REQUIRED_UNLISTED = [];

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function parseDate(value) {
  if (!value || typeof value !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  // Date.UTC rolls 2026-02-30 over to 2 March, which would move the legal deadline; refuse it.
  return d.toISOString().slice(0, 10) === m[0] ? d : null;
}

function addCalendarDays(date, days) {
  if (!date) return null;
  const d = new Date(date.getTime());
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

function addBusinessDays(date, days) {
  if (!date) return null;
  const d = new Date(date.getTime());
  let added = 0;
  while (added < days) {
    d.setUTCDate(d.getUTCDate() + 1);
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) added += 1;
  }
  return d;
}

function addHours(date, hours) {
  if (!date) return null;
  return new Date(date.getTime() + hours * 3_600_000);
}

export function formatDate(date) {
  if (!date) return null;
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function money(n) {
  const value = Number(n) || 0;
  const format = (v) =>
    `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const text = format(Math.abs(value));
  return value < 0 && /[1-9]/.test(text) ? `-${text}` : text;
}

function resolveRule(rule, ctx) {
  if (!rule) return { date: null, description: "no rule modeled" };
  switch (rule.type) {
    case "same_day":
      return {
        date: ctx.separationDate,
        description: `the day of separation${rule.note ? ` (${rule.note})` : ""}`,
      };
    case "calendar_days":
      return {
        date: addCalendarDays(ctx.separationDate, rule.days),
        description: `${rule.days} calendar day${rule.days === 1 ? "" : "s"} after separation${rule.note ? ` (${rule.note})` : ""}`,
      };
    case "business_days":
      return {
        date: addBusinessDays(ctx.separationDate, rule.days),
        description: `${rule.days} business day${rule.days === 1 ? "" : "s"} after separation${rule.note ? ` (${rule.note})` : ""}`,
      };
    case "next_payday":
      return {
        date: ctx.nextPaydayDate,
        description: `the next regularly scheduled payday${rule.note ? ` (${rule.note})` : ""}`,
      };
    case "hours_from_demand":
      return {
        date: addHours(ctx.demandDate, rule.hours),
        description: `${rule.hours} hours after a written demand for payment`,
      };
    case "earlier_of": {
      const subs = rule.options.map((o) => resolveRule(o, ctx));
      const dated = subs.filter((s) => s.date);
      const date = dated.length ? new Date(Math.min(...dated.map((s) => s.date.getTime()))) : null;
      return {
        date,
        description: `the earlier of: ${subs.map((s) => s.description).join("; or ")}`,
      };
    }
    default:
      return { date: null, description: "unrecognized rule" };
  }
}

/**
 * Computes the applicable final-paycheck deadline for a state and
 * separation type, given a separation date and (where the rule needs one)
 * a next scheduled payday or a demand date. Does NOT determine which
 * state's law actually governs, and does NOT model city/county ordinances,
 * commissions, or expense reimbursement -- see the module docstring.
 */
export function finalPaycheckDeadline({
  state = "OTHER",
  separationType = "involuntary",
  separationDate = "",
  nextPaydayDate = "",
  demandDate = "",
  noticeGiven = false,
  demandMade = false,
  accruedPtoHours = 0,
  hourlyRate = 0,
} = {}) {
  const stateInfo = STATE_RULES[state] || null;
  const info = stateInfo || GENERAL_DEFAULT;
  const isOther = !stateInfo;

  const sepDate = parseDate(separationDate);
  const paydayDate = parseDate(nextPaydayDate);
  const demDate = parseDate(demandDate);
  const ctx = { separationDate: sepDate, nextPaydayDate: paydayDate, demandDate: demDate };

  let rule;
  let ruleLabel;
  let usesMinnesotaDemand = false;
  let usesCaliforniaNotice = false;

  let usesNotice = false;

  if (stateInfo && stateInfo.voluntaryNoticeGiven && separationType === "voluntary") {
    usesNotice = true;
    usesCaliforniaNotice = state === "CA";
    rule = noticeGiven ? stateInfo.voluntaryNoticeGiven : stateInfo.voluntaryNoNotice;
    const labels = stateInfo.notice || NOTICE_CA;
    ruleLabel = noticeGiven ? labels.given : labels.notGiven;
  } else if (state === "MN" && separationType === "involuntary") {
    usesMinnesotaDemand = true;
    rule = demandMade ? stateInfo.involuntaryDemand : stateInfo.involuntaryNoDemand;
    ruleLabel = demandMade ? "fired or laid off, written demand already made" : "fired or laid off, no demand made yet";
  } else {
    rule = separationType === "involuntary" ? info.involuntary : info.voluntary;
    ruleLabel = separationType === "involuntary" ? "fired or laid off" : "quit or resigned";
  }

  const resolved = resolveRule(rule, ctx);
  const accruedHours = Math.max(0, num(accruedPtoHours));
  const rate = Math.max(0, num(hourlyRate));
  const ptoPayoutAmount = info.ptoPayout === "required" ? accruedHours * rate : 0;

  const findings = [];

  if (isOther) {
    findings.push({
      severity: "high",
      title: "This state is not modelled: the next-payday date may be later than the law allows",
      detail: `The date below is the next-payday fallback, not this state's statute. Unlisted states known to be stricter on a discharge include ${STRICTER_UNLISTED.join("; ")}; others may be too. Check the state's own rule before relying on this date.`,
    });
  }

  if (!sepDate) {
    findings.push({
      severity: "info",
      title: "Enter a separation date to compute the actual deadline date",
      detail: "Without a separation date, only the rule itself is described -- no calendar date can be computed.",
    });
  }

  if (rule && (rule.type === "next_payday" || (rule.type === "earlier_of" && rule.options.some((o) => o.type === "next_payday"))) && !paydayDate) {
    findings.push({
      severity: "info",
      title: "Enter the next scheduled payday to compute this next-payday-based deadline",
      detail: "This state's rule depends on the employer's own regular pay schedule, which this tool cannot infer -- enter the next scheduled payday to see the exact date.",
    });
  }

  if (usesMinnesotaDemand && demandMade && !demDate) {
    findings.push({
      severity: "info",
      title: "Enter the date the written demand was made to compute the 24-hour deadline",
      detail: "Minnesota's 24-hour clock starts from the employee's written demand for payment, not from the separation date itself.",
    });
  }

  if (usesCaliforniaNotice) {
    findings.push({
      severity: "info",
      title: noticeGiven
        ? "California treats 72+ hours' notice as due on the last day worked"
        : "California gives 3 calendar days when no notice was given",
      detail: noticeGiven
        ? "An employee who gives at least 72 hours' notice before quitting must be paid on their last day worked, the same as a firing."
        : "An employee who quits without giving at least 72 hours' notice must be paid within 3 calendar days of quitting.",
    });
  }

  if (info.ptoPayout === "required") {
    findings.push({
      severity: "high",
      title: `${info.name} requires accrued unused vacation/PTO to be paid out as wages`,
      detail: `Accrued, unused vacation is treated as earned wages in ${info.name} ${info.ptoNoForfeit ? ` and cannot be forfeited by a use-it-or-lose-it policy (${info.ptoNoForfeit})` : "; whether a written policy can make it expire with notice varies, so read the employer's policy too"}. It is due on the same deadline as the rest of the final paycheck.${ptoPayoutAmount > 0 ? ` At the hours and rate entered, that is ${money(ptoPayoutAmount)}.` : ""}`,
    });
  } else if (isOther) {
    findings.push({
      severity: "high",
      title: "Vacation/PTO payout is not modelled for this state",
      detail: `Whether accrued vacation must be paid at separation is not modelled for this state${PTO_REQUIRED_UNLISTED.length ? ` (some unlisted states require it: ${PTO_REQUIRED_UNLISTED.join("; ")})` : ""}. In most states it depends on the employer's written policy or contract. Check the state's own rule before assuming either way.`,
    });
  } else {
    findings.push({
      severity: "info",
      title: `${info.name} leaves vacation/PTO payout to employer policy`,
      detail: `${info.name} does not require accrued unused vacation to be paid out at separation. Whether it is owed depends entirely on the employer's written policy or the employment contract -- check that document rather than assuming either way.`,
    });
  }

  if (state === "CA") {
    findings.push({
      severity: "info",
      title: "California charges a waiting-time penalty for late final pay",
      detail: "If the final paycheck is willfully late, the employee's daily wage keeps accruing as a penalty from the deadline until paid, for up to 30 days (Cal. Lab. Code § 203).",
    });
  }

  findings.push({
    severity: "info",
    title: "This is a deadline lookup, not a full wage-and-hour determination",
    detail: "This tool applies a published state statute to the dates you enter. It does not determine which state's law actually governs (usually the state where the work was performed), does not model city or county ordinances that can be stricter, and does not cover commissions, bonuses, or expense reimbursement rules.",
  });

  return {
    state,
    stateName: info.name,
    isOther,
    citation: info.citation,
    separationType,
    ruleLabel,
    deadlineDate: resolved.date,
    deadlineDescription: resolved.description,
    ptoPayoutRequired: info.ptoPayout === "required",
    ptoPayoutAmount,
    accruedHours,
    hourlyRate: rate,
    usesMinnesotaDemand,
    usesCaliforniaNotice,
    usesNotice,
    findings,
  };
}
