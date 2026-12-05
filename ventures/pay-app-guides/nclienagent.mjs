// North Carolina Notice to Lien Agent: on a private job costing $40,000 or more the owner designates
// a lien agent (N.C. Gen. Stat. § 44A-11.1), and every potential lien claimant, GC included, gives
// that agent a Notice to Lien Agent; one received "no later than 15 days after the first furnishing"
// keeps the lien safe from a later sale or mortgage (§ 44A-11.2(l), (m)). Gives whether the job has a
// lien agent, the 15-day date, what a late notice still protects, the claim of lien filing date
// (§ 44A-12(b)), the suit date (§ 44A-13(a)), the notice's five-year expiry (§ 44A-11.2(r), (s)) and
// a draft of the statute's own form (§ 44A-11.2(i)).
//
// Source: N.C. Gen. Stat. §§ 44A-7, 44A-8, 44A-10, 44A-11, 44A-11.1, 44A-11.2, 44A-12, 44A-13, 44A-23 and
// 103-5, text from ncleg.gov read 2026-11-29, kept in sources/nc-44a.txt (nclienagent.test.mjs
// checks every quoted phrase on the page against it).
//
// Day counting: calendar days from the first or last furnishing at the site. § 103-5 carries an act
// "to be performed in a public office or courthouse" whose last day falls on a Saturday, Sunday or
// legal holiday to the next day the office is open; that reaches filing the claim of lien with the
// clerk of superior court and filing suit, not the Notice to Lien Agent, which is delivered to a
// private lien agent. This module names a weekend but computes no holidays. Pure functions, no I/O.

import { parseDate, isoDate } from "./prelim.mjs";

export { parseDate, isoDate };

const DAY = 86400000;
const addDays = (t, n) => t + n * DAY;
const days = (a, b) => Math.round((b - a) / DAY);
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const weekday = (t) => WEEKDAYS[new Date(t).getUTCDay()];
const weekend = (t) => { const d = new Date(t).getUTCDay(); return d === 0 || d === 6; };

// § 44A-11.1(a): the owner designates a lien agent when "the costs of the undertaking are forty
// thousand dollars ($40,000) or more", except improvements to an existing owner-occupied
// single-family home and accessory buildings incidental to it.
export const THRESHOLD = 40000;

export const ROLES = {
  gc: "I contracted directly with the owner (the general contractor)",
  sub: "A subcontractor or supplier at the site, at any tier",
  offsite: "A lower-tier sub or supplier who never works at the site",
  design: "A design professional (architect, engineer, surveyor, landscape architect)",
};

// Whether a lien agent is (or should be) on this job, and whether this claimant must notify it.
// cost: the undertaking's cost in dollars (blank = unknown). ownerHome: improvement to an existing
// home the owner lives in (or an accessory building to it). posted: the lien agent's contact
// information was on the posted permit or sign, or the owner gave it on request (§ 44A-11.2(n)).
export function applies({ cost, ownerHome = false, posted = true, role = "sub" } = {}) {
  const raw = String(cost ?? "").replace(/[$,\s]/g, "");
  if (raw && !/^\d+(\.\d{1,2})?$/.test(raw)) return { error: "Enter the job's cost as a dollar amount, or leave it blank." };
  const c = raw ? parseFloat(raw) : null;
  if (ownerHome) return { agent: false, why: "No lien agent is required for improvements to an existing single-family home the owner lives in, or for an accessory building incidental to it (§ 44A-11.1(a)). Your lien rights then rest on filing the claim of lien in time." };
  if (c !== null && c < THRESHOLD) return { agent: false, why: `A lien agent is required only where “the costs of the undertaking are forty thousand dollars ($40,000) or more” (§ 44A-11.1(a)). At $${c.toLocaleString("en-US")} the owner need not designate one; if one is posted anyway, notify it: it costs nothing.` };
  const out = { agent: true, cost: c };
  if (!posted) {
    out.needed = false;
    out.why = "If the lien agent's contact information was not on the posted building permit or sign while you were working at the site, and the owner did not give it within seven days of your written request, you do not have to give the notice (§ 44A-11.2(b), (n)). Ask the owner in writing anyway, by a method § 44A-11.2(f) lists; the owner must answer within seven days by the same method (§ 44A-11.2(b)), and a notice once you have the name is cheap insurance.";
    return out;
  }
  out.needed = true;
  if (role === "design") out.why = "A design professional whose contract with the owner does not name the lien agent is treated as having given notice on the day the lien agent receives the owner's designation (§ 44A-11.2(h)). If your contract names the agent, or you contracted with someone other than the owner, give the notice yourself within the 15 days.";
  else if (role === "offsite") out.why = "You still give the notice. Whoever hired you must pass you the lien agent's contact information within three business days of contracting with you, in writing or in your subcontract or purchase order, and is liable for your damages if it does not (§ 44A-11.2(c)). Until you have it, the duty may wait (§ 44A-11.2(b1)).";
  else if (role === "gc") out.why = "The general contractor gives the notice too: a “Potential lien claimant” is “Any person entitled to claim a lien for improvements to real property under this Article who is subject to G.S. 44A-11.1” (§ 44A-7(6a)), and a contractor in contract with the owner has a lien under § 44A-8. A licensed general contractor building a custom home for an unrelated owner who designates the lien agent on the owner's behalf is treated as having given it (§ 44A-11.2(g)).";
  else out.why = "Every potential lien claimant gives the notice, at every tier, suppliers and equipment renters included. Subs below the GC claim through the GC's lien by subrogation (§ 44A-23), and the notice protects that claim too.";
  return out;
}

function status(deadline, today) {
  if (Number.isNaN(today)) return null;
  const left = days(today, deadline);
  return { daysLeft: left, state: left < 0 ? "past" : left === 0 ? "today" : left <= 5 ? "soon" : "open" };
}

// first: first furnishing of labor or materials at the site. sent: day the lien agent received the
// Notice to Lien Agent (optional). last: last furnishing at the site (optional).
export function noticeDates({ first, sent, last, today } = {}) {
  const errors = [];
  const f = parseDate(first);
  if (Number.isNaN(f)) errors.push("Enter the day you first furnished labor or materials at the site as YYYY-MM-DD.");
  const opt = (v, what) => {
    if (!v || !String(v).trim()) return null;
    const t = parseDate(v);
    if (Number.isNaN(t)) errors.push(`Enter ${what} as YYYY-MM-DD, or leave it blank.`);
    return t;
  };
  const s = opt(sent, "the day the lien agent received your notice");
  const l = opt(last, "your last day of furnishing at the site");
  if (errors.length) return { errors };
  if (l !== null && l < f) return { errors: ["The last day of furnishing is before the first; check both dates."] };

  const t = parseDate(today);
  const out = { errors: [], notes: [] };
  const lastDay = addDays(f, 15);
  out.lastDay = isoDate(lastDay);
  out.weekday = weekday(lastDay);
  out.status = status(lastDay, t);
  if (weekend(lastDay)) out.notes.push(`${out.lastDay} is a ${out.weekday}. The notice goes to the lien agent, not to a public office, so § 103-5's carry-over to the next business day does not plainly reach it. Deliver it by ${out.lastDay}; email with a delivery receipt or the lien agent's website works on any day (§ 44A-11.2(f)).`);

  if (s !== null) {
    out.sent = isoDate(s);
    out.onTime = s <= lastDay;
    if (out.onTime) out.protects = "your lien from being cut off by a later sale of the property, and from falling behind a mortgage or deed of trust recorded before you perfect it (§ 44A-11.2(l)(1), (m)(1))";
    else {
      out.protects = "your lien only against a sale or mortgage recorded after the notice reached the lien agent";
      out.notes.push(`Late by ${days(lastDay, s)} day(s). A late notice still counts, but only against a sale to a buyer or a mortgage recorded after the lien agent received it (§ 44A-11.2(l)(2), (m)(2)). If the property was sold to an unrelated buyer before ${out.sent} and you had not already perfected your lien, the lien on the property is gone (§ 44A-11.2(l)); a mortgage recorded before then comes ahead of it (§ 44A-11.2(m)). Your lien on funds is not affected (§ 44A-11.2(o)).`);
    }
    if (s < f) out.notes.push("Delivered before your first furnishing: that is allowed. The notice may be given whether your work is “contracted, started, in process, or completed” (§ 44A-11.2(p)).");
    // Five years on; a 29 February delivery is read as expiring on 28 February (the earlier day).
    const sd = new Date(s), y = sd.getUTCFullYear() + 5, mo = sd.getUTCMonth();
    out.expires = isoDate(Date.UTC(y, mo, Math.min(sd.getUTCDate(), new Date(Date.UTC(y, mo + 1, 0)).getUTCDate())));
    out.notes.push(`Unless cancelled, the notice expires five years after delivery, on ${out.expires} (§ 44A-11.2(r)); it can be renewed once for five more years before then (§ 44A-11.2(s)). On a one- or two-family dwelling, cancel it within a reasonable time once you have confirmed final payment (§ 44A-11.2(q)).`);
  }

  if (l !== null) {
    const fileBy = addDays(l, 120);
    const sueBy = addDays(l, 180);
    out.fileBy = isoDate(fileBy);
    out.fileWeekday = weekday(fileBy);
    out.fileStatus = status(fileBy, t);
    out.sueBy = isoDate(sueBy);
    out.sueWeekday = weekday(sueBy);
    out.sueStatus = status(sueBy, t);
    if (weekend(fileBy)) out.notes.push(`The 120th day, ${out.fileBy}, is a ${out.fileWeekday}. Filing with the clerk is an act in a courthouse, so § 103-5 lets it be done on the next day the office is open; file earlier and the question never comes up.`);
    out.notes.push("Serve a copy of the claim of lien on the record owner (and, for a sub, on the contractor you claim through) by hand or by mail; the lien is perfected on service and filing (§ 44A-11). A claim of lien cannot be amended once filed, only cancelled and refiled within the 120 days (§ 44A-12(d)).");
  }
  return out;
}

// § 44A-11.2(i): the form, which "shall be substantially as follows". The four items in the
// statute's words; the labels in brackets are ours.
export const FORM_ITEMS = [
  ["claimant", "Potential lien claimant's name, mailing address, telephone number, fax number (if available), and email address (if available):"],
  ["hiredBy", "Name of the party with whom the potential lien claimant has contracted to improve the real property described below:"],
  ["property", "A description of the real property sufficient to identify the real property, such as the name of the project, if applicable, the physical address as shown on the building permit or notice received from the owner:"],
];
export const FORM_STATEMENT = "I give notice of my right subsequently to pursue a claim of lien for improvements to the real property described in this notice.";

const clean = (v) => String(v ?? "").trim();

// The notice, in the statute's form, for the claimant's own fill-in. Required items left blank are
// listed; nothing is invented.
export function draft(fields = {}) {
  const v = (k) => clean(fields[k]);
  const missing = [];
  const lines = ["NOTICE TO LIEN AGENT", ""];
  if (v("agent")) lines.push(`To: ${v("agent")} (lien agent)`, "");
  FORM_ITEMS.forEach(([k, label], i) => {
    lines.push(`(${i + 1}) ${label}`, v(k) || "____________________", "");
    if (!v(k)) missing.push(k === "claimant" ? "your name, mailing address and telephone number" : k === "hiredBy" ? "who you contracted with" : "the property description");
  });
  if (v("claimant") && !/\d{3}[\s.)-]*\d{3}[\s.-]*\d{4}/.test(v("claimant"))) missing.push("a telephone number in your details (item 1 asks for one)");
  lines.push(`(4) ${FORM_STATEMENT}`, "");
  lines.push(`Dated: ${v("dated") || "____________________"}`, "", "____________________", "Potential Lien Claimant");
  if (!v("agent")) missing.push("the lien agent's name (from the posted permit or sign, or from the owner)");
  return { text: lines.join("\n"), missing };
}
