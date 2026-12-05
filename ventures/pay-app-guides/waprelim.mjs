// Washington notice to owner: the "notice in writing of the right to claim a lien" that RCW 60.04.031
// asks of subs-of-subs, suppliers and others who did not contract with the owner. Says who sends one,
// the date that covers your first day, what a late notice still protects, the owner-occupied remodel
// rule, and the lien recording date that follows (RCW 60.04.091).
//
// Source: RCW 60.04.031, 60.04.091 and 60.04.141, text from app.leg.wa.gov read 2026-11-28, kept in
// sources/wa-60-04.txt (waprelim.test.mjs checks every quoted phrase on the page against it).
//
// Day counting. The notice "may be given at any time but only protects the right to claim a lien
// for professional services, materials, or equipment supplied after the date which is sixty days
// before" it is mailed by certified or registered mail or delivered with a signed receipt or an
// affidavit of service (RCW 60.04.031(1)); ten days on new construction of a single-family residence.
// So a notice sent on day N covers what you supplied from N - 60 + 1 on. Read literally, a day you
// supplied on N - 60 is not "after" that date, so the last day that still covers your first day is
// first day + 59 (+ 9 for a new house). That is this module's reading, the conservative one; it moves
// nothing off a weekend or holiday, since an earlier notice is always fine. The claim of lien is
// recorded "not later than ninety days after the person has ceased to furnish" (RCW 60.04.091),
// matching PayApps' lien-deadline.ts. Pure functions, no I/O.

import { parseDate, isoDate } from "./prelim.mjs";

export { parseDate, isoDate };

const DAY = 86400000;
const addDays = (t, n) => t + n * DAY;
const days = (a, b) => Math.round((b - a) / DAY);
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const weekday = (t) => WEEKDAYS[new Date(t).getUTCDay()];

export const PROJECTS = {
  commercial: "Commercial, or new residential other than a single-family house",
  newHouse: "New construction of a single-family residence",
  remodel: "Repair, remodel or alteration of an owner-occupied single-family home",
};

export const ROLES = {
  lower: "A sub-subcontractor (hired by another sub)",
  supplier: "A supplier of materials or equipment (to a sub or the prime)",
  firstTier: "A subcontractor hired directly by the prime contractor",
  direct: "I contracted directly with the owner (the prime)",
  laborer: "A worker whose claim is only for my own labor",
};

/** How far back a notice reaches, in days (RCW 60.04.031(1)). */
export const lookback = (project) => (project === "newHouse" ? 10 : 60);

// Who sends. RCW 60.04.031(1) asks it of "every person furnishing professional services, materials,
// or equipment", and (2) excepts three groups; (3) brings first-tier subs back in on an owner-occupied
// remodel and lets the direct contractor off there too.
export function whoSends(project, role) {
  if (role === "direct") return {
    needed: false,
    why: project === "remodel"
      ? "Contracting directly with the owner-occupier, you send no notice and have a lien for the full amount due under your contract (RCW 60.04.031(3)(a))."
      : "A person who contracts directly with the owner or the owner's common law agent sends no notice (RCW 60.04.031(2)(a)).",
  };
  if (role === "laborer") return { needed: false, why: "Laborers whose claim of lien is based solely on performing labor send no notice (RCW 60.04.031(2)(b)), and the notice form itself warns owners that “laborers on your project may claim a lien without sending you a notice”." };
  if (role === "firstTier") {
    if (project === "remodel") return { needed: true, why: "On a remodel of an owner-occupied home, a sub hired by the prime does send the notice: subsection (3)(b) takes back the first-tier exception for anyone who does not contract directly with the owner-occupier (RCW 60.04.031(2)(c), (3)(b)). Send it early: your lien reaches only what the owner has not yet paid the prime when the notice is received." };
    return { needed: false, why: "A subcontractor who contracts directly with the prime contractor sends no notice on a commercial job or a new house (RCW 60.04.031(2)(c)); the exception is lost only on an owner-occupied remodel (subsection (3)(b)). Many first-tier subs send one anyway: it costs a stamp, and it tells the owner you are there." };
  }
  const base = "You did not contract with the owner, so the notice is yours to send: “every person furnishing professional services, materials, or equipment for the improvement of real property shall give the owner or reputed owner notice in writing of the right to claim a lien” (RCW 60.04.031(1)), and without it the lien cannot be enforced (RCW 60.04.031(6)).";
  const prime = " If the prime has complied with RCW 19.27.095, 60.04.230 and 60.04.261, send the prime a copy too (RCW 60.04.031(1)).";
  if (project === "remodel") return { needed: true, why: `${base}${prime} On an owner-occupied remodel your lien reaches only what the owner has not yet paid the prime when the notice is received (RCW 60.04.031(3)(b)), so send it the day you start.` };
  return { needed: true, why: `${base}${prime}` };
}

function status(deadline, today) {
  if (Number.isNaN(today)) return null;
  const left = days(today, deadline);
  return { daysLeft: left, state: left < 0 ? "past" : left === 0 ? "today" : left <= 5 ? "soon" : "open" };
}

// first: first day you supplied. sent: day the notice was or will be mailed or delivered.
// last: last day you supplied, for the RCW 60.04.091 recording date.
export function noticeDates({ project = "commercial", first, sent, last, today } = {}) {
  const errors = [];
  if (!PROJECTS[project]) errors.push("Choose what kind of job it is.");
  const f = parseDate(first);
  if (Number.isNaN(f)) errors.push("Enter the first day you supplied work, materials or equipment as YYYY-MM-DD.");
  const opt = (v, what) => {
    if (!v || !String(v).trim()) return null;
    const t = parseDate(v);
    if (Number.isNaN(t)) errors.push(`Enter ${what} as YYYY-MM-DD, or leave it blank.`);
    return t;
  };
  const s = opt(sent, "the day the notice is sent");
  const l = opt(last, "the last day you supplied");
  if (errors.length) return { errors };
  if (l !== null && l < f) return { errors: ["The last day you supplied is before the first; check both dates."] };

  const back = lookback(project);
  const t = parseDate(today);
  const sendBy = addDays(f, back - 1);
  const out = { errors: [], notes: [], lookback: back };
  out.sendBy = isoDate(sendBy);
  out.weekday = weekday(sendBy);
  out.status = status(sendBy, t);
  out.rule = project === "newHouse"
    ? "the ninth day after you start: a notice on a new single-family house reaches back only to what you supplied after the date ten days before it (RCW 60.04.031(1))"
    : "the 59th day after you start: a notice reaches back only to what you supplied after the date sixty days before it (RCW 60.04.031(1))";
  if (project === "remodel") out.notes.push("On an owner-occupied remodel the date matters less than the owner's payments: your lien can be paid only from what the owner still owes the prime when your notice is received, whether or not it is due yet (RCW 60.04.031(3)(b)). Received means in hand, or three days after certified or registered mailing, not counting Saturdays, Sundays or legal holidays. Send it the day you start.");

  if (s !== null) {
    out.sent = isoDate(s);
    const from = addDays(s, -back + 1);
    out.coversFrom = isoDate(from);
    out.onTime = s <= sendBy;
    if (s < f) out.covers = "all of your work on this job (a notice can go out before you start)";
    else if (out.onTime) out.covers = "all of your work on this job";
    else {
      out.covers = `only what you supplied from ${out.coversFrom} on`;
      out.lostDays = days(f, from);
      out.notes.push(`Sent ${days(sendBy, s)} day(s) after ${out.sendBy}. The notice still counts, but only for what you supplied after ${isoDate(addDays(s, -back))}: ${isoDate(f)} to ${isoDate(addDays(from, -1))} is outside the lien.`);
    }
    if (l !== null && s > l) out.notes.push("The notice is dated after your last day on the job. It still reaches back the same number of days, but nothing after it adds to what it protects; if the lookback misses your work, it protects nothing.");
  }
  if (l !== null) {
    const rec = addDays(l, 90);
    out.recordBy = isoDate(rec);
    out.recordWeekday = weekday(rec);
    out.recordStatus = status(rec, t);
    out.notes.push("Record the claim of lien with the county where the property is, give the owner a copy by certified or registered mail or personal service within 14 days of recording (or lose attorneys' fees and costs against the owner), and sue within eight calendar months of recording (RCW 60.04.091, 60.04.141).");
  }
  return out;
}

// RCW 60.04.031(4): the notice "shall include but not be limited to the following information and
// shall substantially be in the following form". The blanks of that form, in its order.
export const ITEMS = [
  ["to", "To: the owner or reputed owner", "To"],
  ["date", "Date", "Date"],
  ["property", "Re: description of property: street address or general location", "Re"],
  ["from", "From", "From"],
  ["requestedBy", "At the request of: who ordered your services, materials or equipment", "AT THE REQUEST OF"],
  ["sender", "Sender", "Sender"],
  ["address", "Address", "Address"],
  ["phone", "Telephone", "Telephone"],
  ["description", "Brief description of professional services, materials, or equipment provided or to be provided", "Brief description"],
];

const clean = (v) => String(v ?? "").trim();

// A checklist of the form's blanks: each filled or missing. Not the notice itself: the statute's
// form has two sides and fixed wording (IMPORTANT: READ BOTH SIDES ...), which the sender copies from
// RCW 60.04.031(4) in ten-point type.
export function checklist(fields = {}) {
  const v = (k) => clean(fields[k]);
  const missing = [];
  const lines = ["Washington notice to owner: the blanks of the RCW 60.04.031(4) form", ""];
  for (const [k, label] of ITEMS) {
    lines.push(`${label}:`, v(k) || "____________________", "");
    if (!v(k)) missing.push(label.split(":")[0].toLowerCase());
  }
  if (v("first")) lines.push(`First day supplied: ${v("first")}`);
  lines.push("", "Send by certified or registered mail, or deliver it and get a signed receipt or an affidavit of service (RCW 60.04.031(1)(a), (b)). Keep the proof.");
  return { text: lines.join("\n"), missing };
}
