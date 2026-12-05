// Oregon notice of right to a lien (ORS 87.021, form in ORS 87.023): who sends one, the date that
// covers your first day, counted in business days as the statute counts them, what a late notice still
// protects, and the claim of lien date that follows (ORS 87.035).
//
// Source: ORS 87.010, 87.018, 87.021, 87.023, 87.035, 87.039, 87.055 and 187.010, text from
// oregonlegislature.gov (2025 edition) read 2026-11-28, kept in sources/or-87.txt (orprelim.test.mjs
// checks every quoted phrase on the page against it).
//
// Day counting. The notice "only protects the right to perfect a lien for materials, equipment and
// labor or services provided after a date which is eight days, not including Saturdays, Sundays and
// other holidays as defined in ORS 187.010, before the notice is delivered or mailed" (ORS 87.021(1)).
// So from the mailing day we step back eight days that are not a Saturday, Sunday or ORS 187.010
// holiday; the day reached is the cut-off, and what you supplied after it is covered. Read literally,
// work on the cut-off day itself is not "after" it, so the last mailing day that covers your first
// day is the seventh such business day after it (the conservative reading; this module's). Holidays
// are ORS 187.010(1) with (2)'s moves (a Sunday holiday is kept the Monday after, a Saturday one the
// Friday before); days a Governor appoints under ORS 187.020 are not known in advance and not
// counted, which can only make the date early. The claim of lien is filed within 75 days after you
// stopped or after completion of construction, whichever is earlier, for labor, materials and rented
// equipment (ORS 87.035(1)), matching PayApps' lien-deadline.ts. Pure functions, no I/O.

import { parseDate, isoDate } from "./prelim.mjs";

export { parseDate, isoDate };

const DAY = 86400000;
const addDays = (t, n) => t + n * DAY;
const days = (a, b) => Math.round((b - a) / DAY);
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const weekday = (t) => WEEKDAYS[new Date(t).getUTCDay()];

// nth weekday (0 = Sunday) of a month; n = -1 for the last.
function nthWeekday(year, month, wd, n) {
  if (n > 0) {
    const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
    return Date.UTC(year, month, 1 + ((wd - first + 7) % 7) + (n - 1) * 7);
  }
  const lastDate = new Date(Date.UTC(year, month + 1, 0));
  return Date.UTC(year, month, lastDate.getUTCDate() - ((lastDate.getUTCDay() - wd + 7) % 7));
}

const cache = new Map();
/** ORS 187.010 legal holidays in a year, other than Sundays, with (2)'s weekend moves. ISO strings. */
export function oregonHolidays(year) {
  if (cache.has(year)) return cache.get(year);
  const fixed = [[0, 1], [5, 19], [6, 4], [10, 11], [11, 25]].map(([m, d]) => Date.UTC(year, m, d));
  const floating = [
    nthWeekday(year, 0, 1, 3), // Martin Luther King, Jr.'s Birthday, third Monday in January
    nthWeekday(year, 1, 1, 3), // Presidents Day, third Monday in February
    nthWeekday(year, 4, 1, -1), // Memorial Day, last Monday in May
    nthWeekday(year, 8, 1, 1), // Labor Day, first Monday in September
    nthWeekday(year, 10, 4, 4), // Thanksgiving Day, fourth Thursday in November
  ];
  const out = new Set();
  for (const t of [...fixed, ...floating]) {
    const wd = new Date(t).getUTCDay();
    out.add(isoDate(wd === 0 ? addDays(t, 1) : wd === 6 ? addDays(t, -1) : t));
  }
  // A Saturday January 1 of next year is kept on Friday December 31 of this one.
  if (new Date(Date.UTC(year + 1, 0, 1)).getUTCDay() === 6) out.add(`${year}-12-31`);
  cache.set(year, out);
  return out;
}

/** Not a Saturday, Sunday or ORS 187.010 holiday. */
export function isBusinessDay(t) {
  const wd = new Date(t).getUTCDay();
  if (wd === 0 || wd === 6) return false;
  const iso = isoDate(t);
  return !oregonHolidays(+iso.slice(0, 4)).has(iso);
}

/** The day reached by stepping back n business days from t (t itself not counted). */
export function businessDaysBefore(t, n) {
  let d = t;
  for (let k = 0; k < n; ) { d = addDays(d, -1); if (isBusinessDay(d)) k++; }
  return d;
}
/** The day reached by stepping forward n business days from t (t itself not counted). */
export function businessDaysAfter(t, n) {
  let d = t;
  for (let k = 0; k < n; ) { d = addDays(d, 1); if (isBusinessDay(d)) k++; }
  return d;
}

export const PROJECTS = {
  residential: "A home the owner lives in or will live in (up to four units)",
  commercial: "Anything else (commercial, multifamily over four units, a builder's spec or rental)",
};

export const ROLES = {
  supplier: "A supplier of materials only",
  laborMaterial: "A subcontractor providing labor and materials",
  labor: "Labor only",
  equipment: "I rent equipment used on the job",
  direct: "The owner hired me (I am the original contractor)",
};

// Who sends. ORS 87.021(1) excepts work "furnished at the request of the owner"; (3)(b) excepts labor,
// labor and material, and equipment rental on a "commercial improvement", which (3)(b)(A) defines as
// anything not a "residential building" ((3)(b)(B): owner-occupied, not more than four units).
export function whoSends(project, role) {
  if (role === "direct") return { needed: false, why: "Work furnished at the request of the owner needs no notice of right to a lien (ORS 87.021(1))." };
  if (project === "commercial" && role !== "supplier") return { needed: false, why: "On a commercial improvement “A person who performs labor upon a commercial improvement or provides labor and material for a commercial improvement or who rents equipment used in the construction of a commercial improvement need not give the notice” (ORS 87.021(3)(b)). A commercial improvement is anything that is not an owner-occupied residential building of up to four units (ORS 87.021(3)(b)(A), (B)), so a builder's spec house or a rental can count. Suppliers of materials only still send it." };
  const base = "You were not hired by the owner, so a notice of right to a lien is what keeps your lien: one “may be perfected under ORS 87.035 only to the extent that the notice required by subsection (1) of this section is given” (ORS 87.021(3)(a)).";
  if (project === "commercial") return { needed: true, why: `${base} On a commercial job the exception in ORS 87.021(3)(b) covers labor, labor and material, and rented equipment, not materials alone, so a supplier sends it. Send the original contractor a copy within 10 days of the owner's receipt where the contract has the GC indemnify the owner against liens (ORS 87.021(4)).` };
  return { needed: true, why: `${base} On a home the owner lives in, everyone not hired by the owner sends one, subs of every tier, suppliers and equipment renters alike.` };
}

function status(deadline, today) {
  if (Number.isNaN(today)) return null;
  const left = days(today, deadline);
  return { daysLeft: left, state: left < 0 ? "past" : left === 0 ? "today" : left <= 3 ? "soon" : "open" };
}

// first: first day you supplied. sent: day the notice was or will be mailed or delivered.
// last: last day you supplied; completed: completion of construction (ORS 87.045), if known.
export function noticeDates({ first, sent, last, completed, today } = {}) {
  const errors = [];
  const f = parseDate(first);
  if (Number.isNaN(f)) errors.push("Enter the first day you supplied labor, materials or equipment as YYYY-MM-DD.");
  const opt = (v, what) => {
    if (!v || !String(v).trim()) return null;
    const t = parseDate(v);
    if (Number.isNaN(t)) errors.push(`Enter ${what} as YYYY-MM-DD, or leave it blank.`);
    return t;
  };
  const s = opt(sent, "the day the notice is mailed or delivered");
  const l = opt(last, "the last day you supplied");
  const c = opt(completed, "the completion date");
  if (errors.length) return { errors };
  if (l !== null && l < f) return { errors: ["The last day you supplied is before the first; check both dates."] };

  const t = parseDate(today);
  const sendBy = businessDaysAfter(f, 7);
  const out = { errors: [], notes: [] };
  out.sendBy = isoDate(sendBy);
  out.weekday = weekday(sendBy);
  out.status = status(sendBy, t);
  out.rule = "the seventh business day after you start: a notice reaches only what you supplied after the date eight days, not counting Saturdays, Sundays and Oregon's legal holidays, before it is mailed or delivered (ORS 87.021(1))";
  const skipped = [];
  for (let d = addDays(f, 1); d <= sendBy; d = addDays(d, 1)) {
    const wd = new Date(d).getUTCDay();
    if (wd !== 0 && wd !== 6 && !isBusinessDay(d)) skipped.push(isoDate(d));
  }
  if (skipped.length) out.notes.push(`Skipped as a legal holiday under ORS 187.010: ${skipped.join(", ")}.`);

  if (s !== null) {
    out.sent = isoDate(s);
    const cutoff = businessDaysBefore(s, 8);
    out.cutoff = isoDate(cutoff);
    out.coversFrom = isoDate(addDays(cutoff, 1));
    out.onTime = s <= sendBy;
    if (s < f || out.onTime) out.covers = "all of your work on this job";
    else {
      out.covers = `only what you supplied after ${out.cutoff}`;
      out.lostDays = days(f, addDays(cutoff, 1));
      out.notes.push(`Mailed ${days(sendBy, s)} day(s) after ${out.sendBy}. The notice still counts from here on, and reaches back to what you supplied after ${out.cutoff}: ${isoDate(f)} to ${out.cutoff} is outside the lien.`);
    }
  }
  if (l !== null || c !== null) {
    const ends = [l, c].filter((x) => x !== null).map((x) => addDays(x, 75));
    const rec = Math.min(...ends);
    out.recordBy = isoDate(rec);
    out.recordWeekday = weekday(rec);
    out.recordStatus = status(rec, t);
    out.recordRule = l !== null && c !== null
      ? (addDays(l, 75) <= addDays(c, 75) ? "75 days after you stopped, earlier than 75 days after completion (ORS 87.035(1))" : "75 days after completion of construction, earlier than 75 days after you stopped (ORS 87.035(1))")
      : l !== null
        ? "75 days after you stopped; if construction is completed sooner, 75 days after completion comes first (ORS 87.035(1))"
        : "75 days after completion of construction; 75 days after your own last day, if earlier, comes first (ORS 87.035(1))";
    out.notes.push("File the claim of lien with the county recording officer, mail the owner (and any mortgagee) notice of it with a copy within 20 days of filing (ORS 87.039), and sue to foreclose within 120 days of filing (ORS 87.055).");
  }
  return out;
}

// ORS 87.023: the notice "shall include, but not be limited to, the following information and shall
// be substantially in the following form". The blanks of that form, in its order.
export const ITEMS = [
  ["owner", "To: owner", "To"],
  ["ownerAddress", "Owner's address", "Owner’s address"],
  ["mailed", "Date of mailing", "Date of mailing"],
  ["sender", "Who has begun to provide (your company)", "has begun to provide"],
  ["description", "Description of materials, equipment, labor or services", "description of materials, equipment, labor or services"],
  ["orderedBy", "Ordered by", "ordered by"],
  ["property", "The property is located at", "The property is located at"],
  ["name", "Sent by: name", "NAME"],
  ["address", "Address", "ADDRESS"],
  ["phone", "Telephone", "TELEPHONE"],
];

const clean = (v) => String(v ?? "").trim();

// A checklist of the form's blanks: each filled or missing. The notice itself carries ORS 87.023's
// fixed wording, front and back, which the sender copies from the statute.
export function checklist(fields = {}) {
  const v = (k) => clean(fields[k]);
  const missing = [];
  const lines = ["Oregon notice of right to a lien: the blanks of the ORS 87.023 form", ""];
  for (const [k, label] of ITEMS) {
    lines.push(`${label}:`, v(k) || "____________________", "");
    if (!v(k)) missing.push(label.replace(/^To: /, "").toLowerCase());
  }
  if (v("first")) lines.push(`First day supplied: ${v("first")}`);
  lines.push("", "Deliver it in person or by registered or certified mail (ORS 87.018(1)). Keep the receipt.");
  return { text: lines.join("\n"), missing };
}
