// Nevada notice of right to lien (NRS 108.245): who sends one, the date that still covers your first
// day (the notice reaches back 31 days), what a late notice protects, and the notice of lien dates
// that follow (NRS 108.226, including the 15-day notice of intent to lien on residential work).
//
// Source: NRS 108.2214, 108.22116, 108.22148, 108.226, 108.227, 108.228, 108.233 and 108.245, text from
// www.leg.state.nv.us/NRS/NRS-108.html read 2026-12-01, kept in sources/nv-108.txt
// (nvprelim.test.mjs checks every quoted phrase on the page against it).
//
// Day counting. NRS 108.245(1) lets the notice be delivered "at any time after the first delivery of
// material or performance of work or services", and (6) gives a lien "for materials or equipment
// furnished or for work or services performed in the 31 days before the date the notice of right to
// lien is given" and for everything after. The 31 days before day D are D-31 to D-1, so a notice
// given on first + 31 still reaches the first day; that is the date shown. The statute does not say
// whether a notice sent by certified mail is "given" when mailed or when received, so the page says
// to have it delivered by that date. A late notice reaches back to D-31.
//
// Notice of lien (NRS 108.226(1)): within 90 days after the latest of completion of the work of
// improvement and your own last delivery or work, or within 40 days after a valid notice of
// completion is recorded and served (NRS 108.228). Without a completion date the 90 days run from
// your last day, which is the earliest that clock can end (a later completion only moves it later);
// a recorded notice of completion can bring it sooner, and the earlier of the two is shown. On
// multifamily or single-family residences a 15-day notice of intent to lien must be served first and
// extends the time to record by 15 days (NRS 108.226(6)); this module tells you to serve it by the
// unextended date, so the extension is never what saves the lien. Nothing moves a date off a
// weekend or holiday. Matches PayApps' lien-deadline.ts NV entry. Pure functions, no I/O.

import { parseDate, isoDate } from "./prelim.mjs";

export { parseDate, isoDate };

const DAY = 86400000;
const addDays = (t, n) => t + n * DAY;
const days = (a, b) => Math.round((b - a) / DAY);
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const weekday = (t) => WEEKDAYS[new Date(t).getUTCDay()];

export const REACH_BACK = 31;
export const RECORD_DAYS = 90;
export const NOC_DAYS = 40;
export const INTENT_DAYS = 15;

export const PROJECTS = {
  residential: "Single-family or multifamily residences (houses, apartments)",
  nonresidential: "Nonresidential (commercial, industrial, other)",
};

export const ROLES = {
  supplier: "A supplier of materials or equipment",
  sub: "A subcontractor (work, or work and materials)",
  equipment: "I rent equipment used on the job",
  labor: "Labor only (wages)",
  direct: "I contract directly with the owner, or sell materials directly to the owner",
};

// Who sends. NRS 108.245(1): every lien claimant "other than one who performs only labor"; (5): not "A
// prime contractor or other person who contracts directly with an owner or sells materials directly
// to an owner". A lien claimant provides work, material or equipment worth $500 or more (NRS 108.2214).
export function whoSends(role) {
  if (role === "direct") return { needed: false, why: "“A prime contractor or other person who contracts directly with an owner or sells materials directly to an owner is not required to give notice pursuant to this section” (NRS 108.245(5)). Your notice of lien dates below still apply." };
  if (role === "labor") return { needed: false, why: "The notice is required of every lien claimant “other than one who performs only labor” (NRS 108.245(1)), and the bar on liens without it is “except labor” (NRS 108.245(3)). Wages alone need no notice of right to lien." };
  return {
    needed: true,
    why: "You did not contract with the owner, so the notice is what keeps your lien: no lien other than for labor “may be perfected or enforced” under the lien statute “unless the notice has been given” (NRS 108.245(3)). Send a copy to the prime contractor too (NRS 108.245(1)). The lien statute reaches work, material or equipment worth $500 or more (NRS 108.2214).",
  };
}

function status(deadline, today) {
  if (Number.isNaN(today)) return null;
  const left = days(today, deadline);
  return { daysLeft: left, state: left < 0 ? "past" : left === 0 ? "today" : left <= 3 ? "soon" : "open" };
}

// project: residential | nonresidential. role: a ROLES key.
// first: first day you supplied. sent: day the notice was or will be given. last: your last day.
// completed: completion of the work of improvement (NRS 108.22116). noc: day a notice of completion
// was recorded (and served on you under NRS 108.228). All optional except first; dates YYYY-MM-DD.
export function noticeDates({ project = "nonresidential", role = "sub", first, sent, last, completed, noc, today } = {}) {
  const errors = [];
  const f = parseDate(first);
  if (Number.isNaN(f)) errors.push("Enter the first day you delivered materials or equipment or did work as YYYY-MM-DD.");
  const opt = (v, what) => {
    if (!v || !String(v).trim()) return null;
    const t = parseDate(v);
    if (Number.isNaN(t)) errors.push(`Enter ${what} as YYYY-MM-DD, or leave it blank.`);
    return t;
  };
  const s = opt(sent, "the day the notice is delivered");
  const l = opt(last, "the last day you supplied");
  const c = opt(completed, "the completion date");
  const n = opt(noc, "the day the notice of completion was recorded");
  if (errors.length) return { errors };
  if (l !== null && l < f) return { errors: ["The last day you supplied is before the first; check both dates."] };

  const t = parseDate(today);
  const out = { errors: [], notes: [] };
  if (whoSends(role).needed) {
    const sendBy = addDays(f, REACH_BACK);
    out.sendBy = isoDate(sendBy);
    out.weekday = weekday(sendBy);
    out.status = status(sendBy, t);
    out.rule = "31 days after your first day: a notice reaches what you supplied “in the 31 days before the date the notice of right to lien is given” and everything after (NRS 108.245(6))";
    if (s !== null) {
      out.sent = isoDate(s);
      const from = addDays(s, -REACH_BACK);
      out.coversFrom = isoDate(from);
      out.onTime = s <= sendBy;
      if (out.onTime) out.covers = "all of your work on this job";
      else {
        out.covers = `only what you supplied from ${out.coversFrom} on`;
        out.lostDays = days(f, from);
        out.notes.push(`Given ${days(sendBy, s)} day(s) after ${out.sendBy}. The notice still counts from here on and reaches back to ${out.coversFrom}: ${isoDate(f)} to ${isoDate(addDays(from, -1))} is outside the lien.`);
      }
    }
  }

  if (l !== null || c !== null || n !== null) {
    const latest = [l, c].filter((x) => x !== null);
    const options = [];
    if (latest.length) options.push({ t: addDays(Math.max(...latest), RECORD_DAYS), why: c !== null && (l === null || c >= l) ? "90 days after completion of the work of improvement (NRS 108.226(1)(a))" : "90 days after your last day (NRS 108.226(1)(a)); if the work of improvement is completed later, the 90 days run from completion instead" });
    if (n !== null) options.push({ t: addDays(n, NOC_DAYS), why: "40 days after the notice of completion was recorded, if it was recorded and served as NRS 108.228 requires (NRS 108.226(1)(b))" });
    const best = options.reduce((a, b) => (b.t < a.t ? b : a));
    out.recordBy = isoDate(best.t);
    out.recordWeekday = weekday(best.t);
    out.recordStatus = status(best.t, t);
    out.recordRule = options.length > 1 ? `${best.why}, the earlier of the two dates` : best.why;
    if (project === "residential" && role !== "labor") {
      const ext = addDays(best.t, INTENT_DAYS);
      out.intentBy = out.recordBy;
      out.intentWeekday = out.recordWeekday;
      out.recordLatest = isoDate(ext);
      out.notes.push(`Residential work: serve the 15-day notice of intent to lien on both the owner and the prime contractor, in person or by certified mail, by ${out.intentBy}, then record the notice of lien 15 days later. Serving it extends the time to record by 15 days, to ${out.recordLatest}, but a lien without it “may not be perfected or enforced” (NRS 108.226(6)).`);
    }
    out.notes.push("Record the notice of lien with the county recorder, verified under oath (NRS 108.226(3)); serve the owner a copy within 30 days after recording (NRS 108.227(1)) and deliver a copy to the prime contractor (NRS 108.227(3)); and sue to enforce within 6 months after recording, or the lien lapses (NRS 108.233).");
  }
  return out;
}

// NRS 108.245(1): the notice is "in substantially the following form". The blanks of that form, in
// its order: [key, label on the page, the words in the statute's form].
export const ITEMS = [
  ["owner", "To: owner's name and address", "(Owner’s name and address)"],
  ["description", "General description of materials, equipment, work or services", "(General description of materials, equipment, work or services)"],
  ["property", "Property description or street address", "(property description or street address)"],
  ["contractWith", "Under contract with (general contractor or subcontractor)", "(general contractor or subcontractor)"],
  ["claimant", "Claimant (your company, signed)", "(Claimant)"],
];

const clean = (v) => String(v ?? "").trim();

// The notice with the statute's wording and your blanks filled; a blank stays a line.
export function draft(fields = {}) {
  const v = (k) => clean(fields[k]) || "____________________";
  const missing = ITEMS.filter(([k]) => !clean(fields[k])).map(([, label]) => label.replace(/ \(.*\)$/, "").replace(/^To: /, "").toLowerCase());
  const text = [
    "NOTICE OF RIGHT TO LIEN",
    "",
    `To: ${v("owner")}`,
    "",
    "The undersigned notifies you that he or she has supplied materials or equipment or performed work or services as follows:",
    v("description"),
    `for improvement of property identified as ${v("property")} under contract with ${v("contractWith")}.`,
    "",
    "This is not a notice that the undersigned has not been or does not expect to be paid, but a notice required by law that the undersigned may, at a future date, record a notice of lien as provided by law against the property if the undersigned is not paid.",
    "",
    v("claimant"),
    "(Claimant)",
  ].join("\n");
  return { text, missing };
}
