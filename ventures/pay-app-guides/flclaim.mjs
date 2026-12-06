// Florida claim of lien (private works): the 90-day last day to record it, the earlier last day when
// the original contract was terminated, the 15-day service on the owner after recording, and a
// draft of the statutory form, Fla. Stat. § 713.08(3), word for word.
//
// Source: Fla. Stat. § 713.08, 2026 Florida Statutes as published by the Florida Senate
// (flsenate.gov), fetched 2026-12-01; snapshot in sources/fl-713-08.txt (the same file backs PayApps'
// claim of lien, ventures/payapps/packages/lien-waivers/sources/fl-713-08.txt). flclaim.test.mjs
// checks the blank form line by line, and every phrase this file and the page quote, against it.
//
// Day counting: § 713.08(5) says "not later than 90 days after the final furnishing", so the last
// day is the last day of furnishing + 90 calendar days; with a terminated original contract
// (§ 713.07(4)) a lien attaching before the termination is recorded within 90 days after the
// termination or 90 days after final furnishing, "whichever occurs first". § 713.08(4)(c): served on
// the owner "before recording or within 15 days after recording". The section says nothing about
// weekends or holidays, so nothing is moved. Not covered: public works and bonded jobs (§ 255.05,
// § 713.23), the lien's life after recording (the form's warning states it; § 713.22 is not read
// here), and the Notice to Owner itself (florida-notice-to-owner.html, flnto.mjs). Pure functions.

const DAY = 86400000;

export function parseDate(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v ?? "").trim());
  // A year before 1900 is a two-digit typo (Chrome keeps "26" as 0026).
  if (!m || +m[1] < 1900) return NaN;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  const d = new Date(t);
  return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? t : NaN;
}
export const isoDate = (t) => new Date(t).toISOString().slice(0, 10);
const addDays = (t, n) => t + n * DAY;
const days = (a, b) => Math.round((b - a) / DAY);

export const RECORD_DAYS = 90; // § 713.08(5)
export const SERVE_DAYS = 15; // § 713.08(4)(c)

function status(deadline, today) {
  if (Number.isNaN(today)) return null;
  const left = days(today, deadline);
  return { daysLeft: left, state: left < 0 ? "past" : left === 0 ? "today" : left <= 10 ? "soon" : "open" };
}

// last: last day of furnishing; terminated: day the original contract was terminated under
// § 713.07(4) (optional); recorded: day the claim was recorded (optional); served: day it was served
// on the owner (optional); today.
export function claimDates({ last, terminated, recorded, served, today } = {}) {
  const errors = [];
  const l = parseDate(last);
  if (Number.isNaN(l)) errors.push("Enter the last day you furnished labor, services or materials as YYYY-MM-DD.");
  const opt = (v, what) => {
    if (!v || !String(v).trim()) return null;
    const t = parseDate(v);
    if (Number.isNaN(t)) errors.push(`Enter ${what} as YYYY-MM-DD, or leave it blank.`);
    return t;
  };
  const term = opt(terminated, "the day the original contract was terminated");
  const rec = opt(recorded, "the day the claim was recorded");
  const srv = opt(served, "the day the claim was served on the owner");
  if (errors.length) return { errors };
  const t = parseDate(today);

  const byLast = addDays(l, RECORD_DAYS);
  let recordBy = byLast;
  const notes = [];
  let because = "90 days after your last day of furnishing (§ 713.08(5))";
  if (term !== null) {
    const byTerm = addDays(term, RECORD_DAYS);
    if (byTerm < byLast) {
      recordBy = byTerm;
      because = "90 days after the original contract was terminated, which comes first (§ 713.08(5))";
    }
    notes.push(`Terminated contract: for a lien that attached before the termination, the claim may not be recorded after 90 days following the termination or 90 days after your final furnishing, “whichever occurs first” (§ 713.08(5)). That is ${isoDate(recordBy)} here.`);
  }
  const out = { errors: [], recordBy: isoDate(recordBy), because, status: status(recordBy, t), notes };
  if (rec !== null) {
    out.recorded = isoDate(rec);
    out.recordedOnTime = rec <= recordBy;
    if (!out.recordedOnTime) out.notes.push(`Recorded ${days(recordBy, rec)} day(s) after the last day. A claim recorded late is outside § 713.08(5)'s period; talk to a Florida construction attorney about any bond, contract or prompt payment claim you still have.`);
    const serveBy = addDays(rec, SERVE_DAYS);
    out.serveBy = isoDate(serveBy);
    out.serveStatus = srv === null ? status(serveBy, t) : null;
    if (srv !== null) {
      out.served = isoDate(srv);
      out.servedOnTime = srv <= serveBy;
      out.servedHow = srv < rec ? "before recording" : `${days(rec, srv)} day(s) after recording`;
      if (!out.servedOnTime) out.notes.push(`Served ${days(serveBy, srv)} day(s) after the 15th day. Late service makes the claim “voidable to the extent that the failure or delay is shown to have been prejudicial to any person entitled to rely on the service” (§ 713.08(4)(c)): not void, but open to challenge.`);
    }
  } else if (srv !== null) {
    out.served = isoDate(srv);
    out.servedOnTime = true;
    out.servedHow = "before recording";
    out.notes.push("Served before recording: § 713.08(4)(c) allows service “before recording or within 15 days after recording”.");
  }
  return out;
}

// § 713.08(3), from the warning to the notary's identification line, word for word. A {{key}} marks
// a blank; with nothing typed, each blank prints exactly what the statute prints there.
export const WARNING = [
  "WARNING!",
  "THIS LEGAL DOCUMENT REFLECTS THAT A CONSTRUCTION LIEN HAS BEEN PLACED ON THE REAL PROPERTY LISTED HEREIN. UNLESS THE OWNER OF SUCH PROPERTY TAKES ACTION TO SHORTEN THE TIME PERIOD, THIS LIEN MAY REMAIN VALID FOR ONE YEAR FROM THE DATE OF RECORDING, AND SHALL EXPIRE AND BECOME NULL AND VOID THEREAFTER UNLESS LEGAL PROCEEDINGS HAVE BEEN COMMENCED TO FORECLOSE OR TO DISCHARGE THIS LIEN.",
];
export const FORM = [
  ...WARNING,
  "CLAIM OF LIEN",
  "State of {{notaryState}}",
  "County of {{notaryCounty}}",
  "Before me, the undersigned notary public, personally appeared {{affiant}}, who was duly sworn and says that she or he is (the lienor herein) (the agent of the lienor herein {{agentOf}}), whose address is {{lienorAddress}}; and that in accordance with a contract with {{contractedWith}}, lienor furnished labor, services, or materials consisting of {{work}} on the following described real property in {{county}} County, Florida:",
  "{{legal}}",
  "owned by {{owner}} of a total value of ${{total}}, of which there remains unpaid ${{unpaid}}, and furnished the first of the items on {{first}}, and the last of the items on {{last}}; and (if the lien is claimed by one not in privity with the owner) that the lienor served her or his notice to owner on {{ntoDate}}, by {{ntoHow}}; and (if required) that the lienor served copies of the notice on the contractor on {{gcDate}}, by {{gcHow}} and on the subcontractor, {{subName}}, on {{subDate}}, by {{subHow}}.",
  "(Signature)",
  "Sworn to (or affirmed) and subscribed before me this ____ day of ____, (year) , by {{signer}}.",
  "(Signature of Notary Public - State of Florida)",
  "(Print, Type, or Stamp Commissioned Name of Notary Public)",
  "Personally Known ____ OR Produced Identification ____",
  "Type of Identification Produced____________",
];

const BLANK = "____";
const DATE_BLANK = "____, (year) "; // the statute prints "on ____, (year) , and ..."
// [key, what the statute prints when blank, required, label for "still blank", kind]
export const FIELDS = [
  ["notaryState", BLANK, false, "state where it is signed"],
  ["notaryCounty", BLANK, false, "county where it is signed"],
  ["affiant", BLANK, true, "who signs it"],
  ["agentOf", BLANK, false, "lienor's name (agent line)"],
  ["lienorAddress", BLANK, true, "your address"],
  ["contractedWith", BLANK, true, "who you contracted with"],
  ["work", BLANK, true, "labor, services or materials"],
  ["county", BLANK, true, "county where the property is"],
  ["legal", "(Legal description of real property)", true, "legal description"],
  ["owner", BLANK, true, "owner"],
  ["total", BLANK, true, "total value", "money"],
  ["unpaid", BLANK, true, "amount unpaid", "money"],
  ["first", DATE_BLANK, true, "first day of furnishing", "date"],
  ["last", DATE_BLANK, true, "last day of furnishing", "date"],
  ["ntoDate", DATE_BLANK, false, "Notice to Owner date", "date"],
  ["ntoHow", BLANK, false, "how the Notice to Owner was served"],
  ["gcDate", DATE_BLANK, false, "contractor's copy date", "date"],
  ["gcHow", BLANK, false, "how the contractor's copy was served"],
  ["subName", BLANK, false, "subcontractor's name"],
  ["subDate", DATE_BLANK, false, "subcontractor's copy date", "date"],
  ["subHow", BLANK, false, "how the subcontractor's copy was served"],
  ["signer", "(name of person making statement) ", false, "name for the notary's line"],
];

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const clean = (v) => String(v ?? "").replace(/\s+/g, " ").trim();

// "2026-03-03" -> "March 3, 2026"; anything else prints as typed.
export function longDate(v) {
  const t = parseDate(v);
  if (Number.isNaN(t)) return clean(v);
  const d = new Date(t);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

// "$48,250" or "48250.5" -> "48,250.50" (the form prints the "$"); null when not an amount.
export function money(v) {
  const s = clean(v).replace(/^\$\s*/, "").replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const cents = Math.round(Number(s) * 100);
  const whole = Math.floor(cents / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${whole}.${String(cents % 100).padStart(2, "0")}`;
}

export function draftClaim(fields = {}) {
  const missing = [];
  const problems = [];
  const fill = {};
  const amounts = {};
  for (const [key, blank, required, label, kind] of FIELDS) {
    let v = clean(fields[key]);
    // The agent's blank is the lienor's name; the signer strikes the capacity that does not apply.
    if (key === "agentOf" && !v) v = clean(fields.lienorName);
    if (key === "signer" && !v) v = clean(fields.affiant);
    if (v && kind === "money") {
      const m = money(v);
      if (m === null) problems.push(`The ${label} is not an amount in dollars (e.g. 48,250.00).`);
      else amounts[key] = +m.replace(/\D/g, ""); // cents, from the checked amount
      v = m ?? v;
    }
    if (v && kind === "date") v = longDate(v);
    // The form puts its own comma or semicolon after most blanks, and a period after the last two
    // ("Inc." keeps its period before a comma, but must not print "Inc.." at a sentence end).
    if (v && key !== "legal") v = v.replace(/[,;]+$/, "");
    if (v && (key === "subHow" || key === "signer")) v = v.replace(/\.+$/, "");
    if (!v && required) missing.push(label);
    fill[key] = v || blank;
  }
  if (amounts.unpaid !== undefined && amounts.unpaid <= 0) problems.push("The amount unpaid must be more than zero.");
  if (amounts.unpaid !== undefined && amounts.total !== undefined && amounts.unpaid > amounts.total) problems.push("The amount unpaid is more than the total value; check both.");
  const f = parseDate(clean(fields.first)), l = parseDate(clean(fields.last));
  if (!Number.isNaN(f) && !Number.isNaN(l) && l < f) problems.push("The last day of furnishing is before the first; check both.");
  const lines = FORM.map((line) => line.replace(/\{\{(\w+)\}\}/g, (_, k) => fill[k]));
  return { lines, text: lines.join("\n\n"), missing, problems };
}
