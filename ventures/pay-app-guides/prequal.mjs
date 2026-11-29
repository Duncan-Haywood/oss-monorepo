// Subcontractor prequalification readiness check, for subcontractor-prequalification.html.
//
// A GC's prequalification form (its own, or a standard one such as ConsensusDocs 721) asks a sub
// for the same handful of numbers and papers every time: three years of OSHA 300A totals and the
// rates worked from them, three years of workers' comp experience modification rates (EMR), the
// surety's bonding capacity, and licences and other papers that are current. This module takes
// what the sub types, works the rates, and says what a GC's reviewer is likely to stop on.
//
// The rates are OSHA's incidence rate formula (OSHA interpretation letter, 2016-08-23):
//   rate = cases x 200,000 / hours worked by all employees
// TRIR counts every recordable case on the 300A (columns G to J); DART counts the cases with days
// away (H) or job transfer or restriction (I). 200,000 hours is 100 full-time workers for a year.
// The multi-year rate sums cases and hours first, then divides; it is not an average of the yearly
// rates (a small year would otherwise weigh as much as a big one).
//
// Dates follow PayApps' company documents rule (apps/payapps/src/shared/company-documents.ts): a
// paper is expired on and after its expiry day, and expiring within 30 days before it.
//
// Nothing here decides whether a case is recordable (29 CFR 1904.7 is the employer's call), checks
// a licence with a state board, or says what a GC will accept: limits are the ones the user types.

export const OSHA_BASE_HOURS = 200000;
export const EXPIRING_DAYS = 30;

/** "1,234,567" or "1234567.5" -> number; "" -> null; anything else throws. */
export function parseNumber(v, what = "value") {
  if (v === null || v === undefined) return null;
  const s = String(v).trim().replace(/^\$/, "").replace(/,/g, "");
  if (s === "") return null;
  if (!/^\d+(\.\d+)?$/.test(s)) throw new Error(`"${String(v).trim()}" is not a ${what}`);
  return Number(s);
}

/** Money with k/M suffixes: "2.5M", "$750k", "1,000,000". */
export function parseMoney(v) {
  if (v === null || v === undefined) return null;
  const t = String(v).trim();
  if (t === "") return null;
  const s = t.replace(/^\$/, "").replace(/,/g, "");
  const digits = /[kKmM]$/.test(s) ? s.slice(0, -1) : s;
  const mult = { k: 1e3, m: 1e6 }[s.slice(-1).toLowerCase()] ?? 1;
  if (!/^\d+(?:\.\d+)?$/.test(digits)) throw new Error(`"${t}" is not an amount: write 750000, $750,000, 750k or 2.5M`);
  return Math.round(Number(digits) * mult * 100) / 100;
}

/** cases x 200,000 / hours, to two decimals as forms ask; null when there are no hours. */
export function incidenceRate(cases, hours) {
  if (!(hours > 0)) return null;
  return Math.round((cases * OSHA_BASE_HOURS / hours) * 100) / 100;
}

/**
 * One row's cells: tabs when the row has any (a spreadsheet paste), else commas outside double
 * quotes, so "104,000" in quotes stays one cell. Returns { cells, quoted } or a string error.
 */
export function splitCsvLine(line) {
  if (line.includes("\t")) { const cells = line.split("\t").map((c) => c.trim()); return { cells, quoted: cells.map(() => true) }; }
  const cells = [], quoted = [];
  let cur = "", inQuotes = false, wasQuoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else cur += ch;
    } else if (ch === '"') { inQuotes = true; wasQuoted = true; }
    else if (ch === ",") { cells.push(cur.trim()); quoted.push(wasQuoted); cur = ""; wasQuoted = false; }
    else cur += ch;
  }
  if (inQuotes) return "a double quote is never closed";
  cells.push(cur.trim()); quoted.push(wasQuoted);
  return { cells, quoted };
}

/** An unquoted "96" then "500" in a comma row is 96,500 cut in two: say so rather than misread it. */
function thousandsSplit(cells, quoted) {
  for (let k = 1; k + 1 < cells.length; k++) {
    if (!quoted[k] && !quoted[k + 1] && /^\d{1,3}$/.test(cells[k]) && /^\d{3}$/.test(cells[k + 1])) {
      return `${cells[k]},${cells[k + 1]} looks like a number with a thousands comma: write ${cells[k]}${cells[k + 1]}, or put it in double quotes`;
    }
  }
  return null;
}

/**
 * OSHA 300A years, one per line: year, hours worked, recordable cases, DART cases[, fatalities].
 * A first line that does not start with a year is a header. Returns { years, errors }.
 */
export function parseOshaYears(text) {
  const years = [], errors = [];
  const lines = String(text ?? "").split(/\r?\n/);
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const n = i + 1;
    const split = splitCsvLine(line);
    if (typeof split === "string") { errors.push(`Line ${n}: ${split}`); return; }
    const { cells, quoted } = split;
    if (i === 0 && !/^\d{4}$/.test(cells[0])) return; // header
    const cut = thousandsSplit(cells, quoted);
    if (cut) { errors.push(`Line ${n}: ${cut}`); return; }
    if (!/^\d{4}$/.test(cells[0])) { errors.push(`Line ${n}: start with the year, e.g. 2025`); return; }
    if (cells.length < 4) { errors.push(`Line ${n}: needs year, hours, recordable cases and DART cases`); return; }
    try {
      const hours = parseNumber(cells[1], "number of hours");
      const recordable = parseNumber(cells[2], "case count");
      const dart = parseNumber(cells[3], "case count");
      const fatalities = cells[4] === undefined ? 0 : (parseNumber(cells[4], "case count") ?? 0);
      if (hours === null || recordable === null || dart === null) throw new Error("hours, recordable and DART cases are all needed");
      if (!(hours > 0)) throw new Error("hours worked must be more than 0");
      for (const c of [recordable, dart, fatalities]) if (!Number.isInteger(c)) throw new Error("case counts are whole numbers");
      if (dart > recordable) throw new Error("DART cases are part of the recordable cases, so cannot be more");
      if (fatalities > recordable) throw new Error("deaths are recordable cases too, so cannot be more");
      const year = /^\d{4}$/.test(cells[0]) ? Number(cells[0]) : NaN;
      if (years.some((y) => y.year === year)) throw new Error(`${cells[0]} is listed twice`);
      years.push({ year, hours, recordable, dart, fatalities });
    } catch (e) {
      errors.push(`Line ${n}: ${e.message}`);
    }
  });
  years.sort((a, b) => b.year - a.year);
  return { years, errors };
}

/** Each year's TRIR and DART, and the combined rate over all years given (cases and hours summed). */
export function oshaRates(years) {
  const rows = years.map((y) => ({ ...y, trir: incidenceRate(y.recordable, y.hours), dartRate: incidenceRate(y.dart, y.hours) }));
  const hours = years.reduce((s, y) => s + y.hours, 0);
  const recordable = years.reduce((s, y) => s + y.recordable, 0);
  const dart = years.reduce((s, y) => s + y.dart, 0);
  const fatalities = years.reduce((s, y) => s + y.fatalities, 0);
  return { rows, combined: { hours, recordable, dart, fatalities, trir: incidenceRate(recordable, hours), dartRate: incidenceRate(dart, hours) } };
}

/**
 * Papers, one per line: name, expiry date (YYYY-MM-DD, or blank / "none" for a paper with no
 * expiry such as a W-9). Returns { docs, errors }.
 */
export function parseDocuments(text) {
  const docs = [], errors = [];
  String(text ?? "").split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const n = i + 1;
    const split = splitCsvLine(line);
    if (typeof split === "string") { errors.push(`Line ${n}: ${split}`); return; }
    const { cells } = split;
    if (i === 0 && /^(document|paper|name)$/i.test(cells[0])) return; // header
    const name = cells[0];
    const when = (cells[1] ?? "").trim();
    if (!name) { errors.push(`Line ${n}: needs the paper's name`); return; }
    if (when === "" || /^(none|no expiry|n\/a|-)$/i.test(when)) { docs.push({ name, expires: null }); return; }
    if (!isIsoDate(when)) { errors.push(`Line ${n}: "${when}" is not a date: write it as 2027-06-30, or leave it blank`); return; }
    docs.push({ name, expires: when });
  });
  return { docs, errors };
}

export function isIsoDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s));
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

/** Whole days from a to b (ISO dates), b - a. */
export function daysBetween(a, b) {
  const p = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((p(b) - p(a)) / 86400000);
}

/** "no_expiry" | "expired" (on and after the day) | "expiring" (within 30 days before) | "current". */
export function documentStatus(expires, asOf) {
  if (!expires) return "no_expiry";
  const left = daysBetween(asOf, expires);
  if (left <= 0) return "expired";
  if (left <= EXPIRING_DAYS) return "expiring";
  return "current";
}

/**
 * Whether the job fits the surety's capacity as typed: the job within the single-job limit, and
 * the bonded backlog plus the job within the aggregate. Null fields are skipped.
 */
export function bondingFit({ single = null, aggregate = null, backlog = null, job = null } = {}) {
  const out = { single, aggregate, backlog, job, singleOk: null, aggregateOk: null, aggregateLeft: null };
  if (job !== null && single !== null) out.singleOk = job <= single;
  if (aggregate !== null) {
    out.aggregateLeft = Math.round((aggregate - (backlog ?? 0)) * 100) / 100;
    if (job !== null) out.aggregateOk = (backlog ?? 0) + job <= aggregate;
  }
  return out;
}

export function usd(n) {
  const s = Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return (n < 0 ? "-$" : "$") + s;
}

/**
 * The whole check. input: { oshaText, emrs: [newest, ...] (numbers or null), maxEmr, maxTrir,
 * maxDart, docsText, asOf, bonding: {single, aggregate, backlog, job} }.
 * Returns { osha, emr, docs, bonding, flags, ready, errors } where flags are the things a reviewer
 * is likely to stop on, worst first, each { level: "stop" | "check", text }.
 */
export function check(input) {
  const errors = [];
  const flags = [];
  const { years, errors: oErr } = parseOshaYears(input.oshaText);
  errors.push(...oErr.map((e) => `OSHA years: ${e}`));
  const osha = oshaRates(years);
  const { docs: rawDocs, errors: dErr } = parseDocuments(input.docsText);
  errors.push(...dErr.map((e) => `Papers: ${e}`));
  const asOf = input.asOf;
  if (!isIsoDate(asOf)) throw new Error("the date to check against must be a date (YYYY-MM-DD)");

  if (years.length === 0) {
    flags.push({ level: "check", text: "No OSHA 300A years given. Most forms ask for three. A company with 10 or fewer employees at all times last year does not have to keep OSHA records (29 CFR 1904.1); say so on the form rather than leaving it blank." });
  } else if (years.length < 3) {
    flags.push({ level: "check", text: `Only ${years.length} OSHA ${years.length === 1 ? "year" : "years"} given; most forms ask for the last three. If the company is newer, say when it started.` });
  }
  const yearsDesc = years.map((y) => y.year);
  for (let i = 1; i < yearsDesc.length; i++) {
    if (yearsDesc[i - 1] - yearsDesc[i] !== 1) { flags.push({ level: "check", text: `The OSHA years skip from ${yearsDesc[i]} to ${yearsDesc[i - 1]}: a reviewer will ask for the missing year.` }); break; }
  }
  if (osha.combined.fatalities > 0) flags.push({ level: "stop", text: `${osha.combined.fatalities} work-related ${osha.combined.fatalities === 1 ? "death" : "deaths"} on the 300A in these years. Expect questions: have the incident review and what changed ready.` });
  const maxTrir = input.maxTrir ?? null, maxDart = input.maxDart ?? null;
  for (const r of osha.rows) {
    if (maxTrir !== null && r.trir > maxTrir) flags.push({ level: "stop", text: `${r.year} TRIR ${r.trir.toFixed(2)} is above the GC's limit of ${maxTrir}.` });
    if (maxDart !== null && r.dartRate > maxDart) flags.push({ level: "stop", text: `${r.year} DART rate ${r.dartRate.toFixed(2)} is above the GC's limit of ${maxDart}.` });
  }

  const emrs = (input.emrs ?? []).filter((e) => e !== null && e !== undefined);
  for (const e of emrs) if (!(e > 0 && e < 10)) throw new Error(`an EMR of ${e} is not a modification factor (they read like 0.85 or 1.12)`);
  const maxEmr = input.maxEmr ?? null;
  const emr = { values: emrs, current: emrs[0] ?? null };
  if (emrs.length === 0) {
    flags.push({ level: "check", text: "No EMR given. Ask your agent or insurer for the experience rating worksheet or a letter with the last three years' modification factors. A company too small to be experience rated has no EMR: get a letter from the agent that says so." });
  } else {
    emrs.forEach((e, i) => {
      if (maxEmr !== null && e > maxEmr) flags.push({ level: "stop", text: `${i === 0 ? "Current" : i === 1 ? "Last year's" : "Earlier"} EMR ${e.toFixed(2)} is above the GC's limit of ${maxEmr.toFixed(2)}.` });
    });
    if (maxEmr === null && emr.current > 1) flags.push({ level: "check", text: `Current EMR ${emr.current.toFixed(2)} is above 1.00 (a debit mod: losses above what is expected for a company your size and trade). Many forms ask you to explain one; have the reason and what changed ready.` });
    if (emrs.length >= 2 && emrs[0] > emrs[1]) flags.push({ level: "check", text: `EMR went up from ${emrs[1].toFixed(2)} to ${emrs[0].toFixed(2)}. A reviewer reads the trend; say what drove it.` });
  }

  const docs = rawDocs.map((d) => ({ ...d, status: documentStatus(d.expires, asOf), daysLeft: d.expires ? daysBetween(asOf, d.expires) : null }));
  for (const d of docs) {
    if (d.status === "expired") flags.push({ level: "stop", text: `${d.name} expired ${d.expires}. Renew it before sending the form; an expired paper is the quickest way to be sent back.` });
    else if (d.status === "expiring") flags.push({ level: "check", text: `${d.name} expires ${d.expires}, in ${d.daysLeft} ${d.daysLeft === 1 ? "day" : "days"}. Send the renewal with the form, or say when it is due.` });
  }

  const bonding = bondingFit(input.bonding ?? {});
  if (bonding.singleOk === false) flags.push({ level: "stop", text: `This job (${usd(bonding.job)}) is over the single-job bonding limit (${usd(bonding.single)}). Ask the surety before bidding whether it will bond this one.` });
  if (bonding.aggregateOk === false) flags.push({ level: "stop", text: `Bonded backlog ${usd(bonding.backlog ?? 0)} plus this job (${usd(bonding.job)}) is over the aggregate limit (${usd(bonding.aggregate)}): ${usd(Math.max(bonding.aggregateLeft, 0))} is left.` });
  if (bonding.single === null && bonding.aggregate === null) flags.push({ level: "check", text: "No bonding capacity given. If the job needs bonds, get a current bonding letter from the surety with the single and aggregate limits; if the company is not bonded, say so." });

  flags.sort((a, b) => (a.level === b.level ? 0 : a.level === "stop" ? -1 : 1));
  return { osha, emr, docs, bonding, flags, errors, ready: !flags.some((f) => f.level === "stop") && errors.length === 0 };
}

/** The figures as plain text to paste into a GC's form or an email. */
export function summaryText(res, { company = "" } = {}) {
  const lines = [];
  lines.push(`${company ? company + ": " : ""}prequalification figures`);
  if (res.osha.rows.length) {
    lines.push("", "OSHA 300A (rate = cases x 200,000 / hours worked)");
    for (const r of res.osha.rows) lines.push(`${r.year}: ${r.hours.toLocaleString("en-US")} hours, ${r.recordable} recordable, ${r.dart} DART, ${r.fatalities} fatalities; TRIR ${r.trir.toFixed(2)}, DART ${r.dartRate.toFixed(2)}`);
    if (res.osha.rows.length > 1) {
      const c = res.osha.combined;
      lines.push(`${res.osha.rows.length} years combined: TRIR ${c.trir.toFixed(2)}, DART ${c.dartRate.toFixed(2)}`);
    }
  }
  if (res.emr.values.length) lines.push("", `EMR, newest first: ${res.emr.values.map((e) => e.toFixed(2)).join(", ")}`);
  const b = res.bonding;
  if (b.single !== null || b.aggregate !== null) {
    lines.push("", `Bonding: ${b.single !== null ? "single " + usd(b.single) : ""}${b.single !== null && b.aggregate !== null ? ", " : ""}${b.aggregate !== null ? "aggregate " + usd(b.aggregate) : ""}${b.backlog !== null ? `, bonded backlog ${usd(b.backlog)}` : ""}`);
  }
  if (res.docs.length) {
    lines.push("", "Papers on file");
    for (const d of res.docs) lines.push(`${d.name}: ${d.expires ? (d.status === "expired" ? `EXPIRED ${d.expires}` : `expires ${d.expires}`) : "no expiry date"}`);
  }
  return lines.join("\n");
}
