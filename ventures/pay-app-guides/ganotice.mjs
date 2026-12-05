// Georgia notice to contractor: the notice a sub-subcontractor or supplier with no contract with the
// contractor sends to the owner and the contractor named in a filed notice of commencement, within 30
// days of the later of the notice of commencement's filing and its own first delivery to the property
// (O.C.G.A. § 44-14-361.5(a)). Gives who sends it, the last day, when the section does not apply (no
// notice of commencement filed, § 44-14-361.5(d); no copy given within ten calendar days of a written
// request, § 44-14-361.5(b)), and the claim of lien dates that follow (§ 44-14-361.1(a)(2), (3)).
//
// Source: O.C.G.A. § 44-14-361.5, text in sources/ga-44-14-361-5.txt (ga-notice.test.mjs checks every
// quoted phrase on the page and here against it). § 44-14-361.1 is paraphrased, not quoted: its
// 90-day, two-business-day, 365-day and 30-day periods were read on FindLaw's copy ("Current as of
// March 28, 2024") on 2026-12-02 and match ventures/mechanics-lien-deadline-calculator's Georgia rule.
//
// Unlike Ohio's, California's or Arizona's, Georgia's section says nothing about a late notice still
// covering part of the work, so this module claims nothing for one: it reports it as late.
//
// Day counting: calendar days as the section states them. Georgia's general rule for a period that
// ends on a weekend or holiday is not read or computed here; the module reports the weekday and plans
// on the unmoved date. Pure functions, no I/O.

import { parseDate, isoDate } from "./prelim.mjs";

export { parseDate, isoDate };

const DAY = 86400000;
const addDays = (t, n) => t + n * DAY;
const days = (a, b) => Math.round((b - a) / DAY);
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const weekday = (t) => WEEKDAYS[new Date(t).getUTCDay()];

export const ROLES = {
  lower: "A subcontractor or supplier hired by a subcontractor (no contract with the contractor)",
  sub: "A subcontractor or supplier hired by the contractor",
  direct: "I am the contractor (in contract with the owner)",
};

export const JOBS = {
  filed: "A notice of commencement has been filed for the job",
  none: "No notice of commencement has been filed (yet)",
  public: "A public job (state, county, city, school and the like)",
};

// § 44-14-361.5(a): "any person having a right to a lien who does not have privity of contract with
// the contractor" sends it, and only "for a project on which there has been filed with the clerk of
// the superior court a notice of commencement". (d): no notice of commencement, no section.
export function whoSends(role, job) {
  if (!ROLES[role]) return { needed: null, why: "Choose your role on the job." };
  if (!JOBS[job]) return { needed: null, why: "Choose what kind of job it is." };
  if (job === "public") return { needed: null, why: "Public property in Georgia is not liened; a sub or supplier on a public job is paid through the contractor's payment bond, under a different statute. This page covers private jobs: see the state bond claims guide for public ones." };
  if (role === "direct") return { needed: false, why: "The notice to contractor is sent to you, not by you: § 44-14-361.5 asks it of a claimant “who does not have privity of contract with the contractor”. As the contractor, file the notice of commencement (or see that the owner does) within 15 days after you physically start, and give a copy to any sub or supplier who asks in writing." };
  if (role === "sub") return { needed: false, why: "You have a contract with the contractor, so the section does not ask you for a notice to contractor: it is for a claimant “who does not have privity of contract with the contractor” (§ 44-14-361.5(a)). Your lien still has its own deadlines (below)." };
  if (job === "none") return { needed: false, why: "“The failure to file a notice of commencement shall render the provisions of this Code section inapplicable” (§ 44-14-361.5(d)). With none filed, no notice to contractor is needed. If one is filed later, you have 30 days from its filing: ask the contractor for it in writing and enter its filing date below." };
  return { needed: true, why: "You have no contract with the contractor and a notice of commencement is filed, so you send a notice to contractor to the owner (or the owner's agent) and to the contractor, at the addresses in the notice of commencement, by registered or certified mail or statutory overnight delivery (§ 44-14-361.5(a), (c))." };
}

function status(deadline, today) {
  if (Number.isNaN(today)) return null;
  const left = days(today, deadline);
  return { daysLeft: left, state: left < 0 ? "past" : left === 0 ? "today" : left <= 5 ? "soon" : "open" };
}

// first: first delivery of labor, services or materials to the property. filed: day the notice of
// commencement was filed with the clerk of the superior court. requested: day the contractor received
// your written request for a copy. received: day you got the copy. sent: day the notice to contractor
// was or will be sent. last: last day of your work, for the claim of lien (§ 44-14-361.1(a)(2)).
export function noticeDates({ first, filed, requested, received, sent, last, today } = {}) {
  const errors = [];
  const f = parseDate(first);
  if (Number.isNaN(f)) errors.push("Enter the day you first delivered labor, services or materials to the property as YYYY-MM-DD.");
  const opt = (v, what) => {
    if (!v || !String(v).trim()) return null;
    const t = parseDate(v);
    if (Number.isNaN(t)) errors.push(`Enter ${what} as YYYY-MM-DD, or leave it blank.`);
    return t;
  };
  const n = opt(filed, "the day the notice of commencement was filed");
  const q = opt(requested, "the day the contractor received your written request");
  const g = opt(received, "the day you got a copy of the notice of commencement");
  const s = opt(sent, "the day the notice to contractor is sent");
  const l = opt(last, "your last day of work");
  if (errors.length) return { errors };
  if (g !== null && q !== null && g < q) return { errors: ["The copy arrived before your request did; check both dates."] };
  if (l !== null && l < f) return { errors: ["The last day of work is before the first; check both dates."] };

  const t = parseDate(today);
  const out = { errors: [], notes: [] };
  let lastDay = addDays(f, 30);
  out.rule = "30 days following your first delivery of labor, services or materials to the property (§ 44-14-361.5(a))";
  if (n !== null && n > f) {
    lastDay = addDays(n, 30);
    out.rule = "30 days from the filing of the notice of commencement, since it was filed after you started: the section takes whichever is later (§ 44-14-361.5(a))";
  }
  out.lastDay = isoDate(lastDay);
  out.weekday = weekday(lastDay);
  out.status = status(lastDay, t);
  if (out.weekday === "Saturday" || out.weekday === "Sunday") out.notes.push(`${out.lastDay} is a ${out.weekday}. This page does not move a deadline off a weekend: send it the business day before.`);

  if (q !== null) {
    const due = addDays(q, 10);
    out.copyDue = isoDate(due);
    if (g !== null && g > due) {
      out.inapplicable = true;
      out.notes.push(`The copy reached you after ${out.copyDue}, more than ten calendar days after the contractor got your written request. The section says that failure “shall render the provision of this Code section inapplicable to the subcontractor, materialman, or person making the request” (§ 44-14-361.5(b)): no notice to contractor is required of you. Keep proof of when your request was received; sending the notice anyway costs one certified letter.`);
    } else if (g === null) {
      out.notes.push(`The contractor must give you a copy within ten calendar days of receiving your request, by ${out.copyDue} (§ 44-14-361.5(b)). If it does not, the section does not apply to you; keep proof of when your request was received.`);
    }
  }

  if (s !== null) {
    out.sent = isoDate(s);
    out.onTime = s <= lastDay;
    if (!out.onTime) {
      out.lateBy = days(lastDay, s);
      out.notes.push(`Late by ${out.lateBy} day(s). The section asks for the notice “To make good the liens” it covers and does not say a late notice keeps any part of the lien, so do not count on one. Talk to a Georgia construction lawyer before relying on a lien for this job; a payment bond, if the notice of commencement names a surety, is a separate route.`);
    }
  }
  if (l !== null) {
    const by = addDays(l, 90);
    out.lienBy = isoDate(by);
    out.lienRule = "90 days after your last work or delivery of materials (§ 44-14-361.1(a)(2))";
    out.lienStatus = status(by, t);
    out.notes.push("Within two business days after filing the claim of lien, send a copy to the owner, and, where a notice of commencement was filed, to the contractor at its address on that notice, by registered or certified mail or statutory overnight delivery. Then bring the lien action within 365 days of filing, and file a notice of it within 30 days of bringing it (§ 44-14-361.1(a)(2), (3)).");
  }
  return out;
}

// The notice as plain text: the four items § 44-14-361.5(c) lists, in its order, addressed to the
// owner (or its agent) and the contractor at the notice of commencement's addresses. Georgia prints
// no form; a blank entry prints as a line to write on.
const LINE = "________________________";
const val = (v) => (v && String(v).trim() ? String(v).trim() : LINE);
export function letterText({ me, hiredBy, owner, gc, project, work, value, signer } = {}, date) {
  const d = parseDate(date);
  return [
    "NOTICE TO CONTRACTOR",
    "(O.C.G.A. § 44-14-361.5)",
    "",
    `Date: ${Number.isNaN(d) ? LINE : isoDate(d)}`,
    "Sent by registered or certified mail or statutory overnight delivery",
    "",
    "To the owner or the owner's agent, at the address in the notice of commencement:",
    val(owner),
    "",
    "To the contractor, at the address in the notice of commencement:",
    val(gc),
    "",
    "1. Name, address and telephone number of the person providing labor, services or materials:",
    val(me),
    "",
    "2. Name and address of each person at whose instance the labor, services or materials are being furnished:",
    val(hiredBy),
    "",
    "3. Name and location of the project, as set forth in the notice of commencement:",
    val(project),
    "",
    "4. Description of the labor, services or materials being provided:",
    val(work),
    `Contract price, anticipated value or amount claimed to be due, if known: ${value && String(value).trim() ? String(value).trim() : "not known"}`,
    "",
    `Signed: ${LINE}`,
    `Name and title: ${val(signer)}`,
  ].join("\n");
}
