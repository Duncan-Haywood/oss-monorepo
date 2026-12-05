#!/usr/bin/env node
// Sales agent list source (PayApps outbound, parts 1 and 2): a prospect list of Washington subcontractors working public jobs, built from the
// state's own open data. Every subcontractor on a Washington public works job files a "Statement of Intent to
// Pay Prevailing Wages" with Labor & Industries before it is paid, and L&I publishes those filings on
// data.wa.gov (dataset t9je-9qwa, "L&I Intent Project Details", with the filer's business email and phone as
// filed). These are the companies PayApps is built for: they bill a GC monthly against a schedule of values with
// retainage held (RCW 60.28), and Washington wants their certified payroll filed online.
//
// What this does, and what it never does:
// - It reads three official open-data APIs (Socrata SODA) and joins them: the intents, the contractor
//   registrations (m8qx-ubtq) for the entity type and whether the registration is active, and the
//   journey-level trades and wages filed on each intent (h95x-vpyj) for the trade the company actually
//   works on public jobs (the registration's trade is "General" for most; part 2, 2026-11-30).
// - It ranks companies by how much public subcontract work they filed in the window and how many different
//   GCs hired them (more GCs, more pay-app formats and portals to keep up with). The weights are a judgment,
//   written below, not a measured conversion rate.
// - It drops individuals (sole proprietors filing under their own name) by default, inactive registrations,
//   anyone on your suppression file, and rows with no email; it guesses no address and reads no website.
// - It writes the list only to a path OUTSIDE this repository (the list holds business contacts as filed with
//   the state; nothing personal goes in the tree), and `--summary` prints counts only, never a name.
// - It sends nothing. The CSV's headers are the ones `ventures/sales-agent/research.mjs` reads (Company name,
//   Email, Industry, Country/Region, Website), so the next step is drafts in an approval queue, sent by a person
//   under CAN-SPAM (identity, postal address, a working unsubscribe that is honoured).
//
// Usage:
//   node wa-public-works.mjs --out ~/prospects/wa.csv [--days 365] [--min-jobs 2] [--suppress file]
//                         [--include-individuals] [--summary]
//   SOCRATA_APP_TOKEN (optional) raises the API's rate limit; the script works without it.
import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { homedir } from "node:os";
import { pathToFileURL } from "node:url";

export const HOST = "https://data.wa.gov";
export const INTENTS = "t9je-9qwa";
export const LICENSES = "m8qx-ubtq";
export const TRADES = "h95x-vpyj";

// L&I's prevailing-wage trade names, as filed, to the words a first line would use ("works in construction -
// electrical"). A trade not listed is lowercased as filed. Residential variants share their trade's words.
export const TRADE_WORDS = {
  "power equipment operators": "sitework and heavy equipment",
  "power equipment operators- underground sewer & water": "underground utilities",
  "laborers": "general labor and sitework",
  "laborers - underground sewer & water": "underground utilities",
  "truck drivers": "trucking and hauling",
  "truck drivers - ready mix": "ready-mix concrete",
  "electricians - inside": "electrical",
  "residential electricians": "electrical",
  "electricians - powerline construction": "powerline construction",
  "electronic technicians": "low voltage and electronic systems",
  "telecommunication technicians": "telecommunications",
  "telephone line construction - outside": "outside telecom lines",
  "carpenters": "carpentry",
  "residential carpenters": "carpentry",
  "plumbers & pipefitters": "plumbing and pipefitting",
  "residential plumbers & pipefitters": "plumbing and pipefitting",
  "sheet metal workers": "sheet metal and HVAC ductwork",
  "residential sheet metal workers": "sheet metal and HVAC ductwork",
  "refrigeration & air conditioning mechanics": "HVAC and refrigeration",
  "residential refrigeration & air conditioning mechanics": "HVAC and refrigeration",
  "heating equipment mechanics": "heating equipment",
  "cement masons": "concrete finishing",
  "residential cement masons": "concrete finishing",
  "fence erectors": "fencing",
  "landscape construction": "landscaping",
  "landscape maintenance": "landscape maintenance",
  "flaggers": "traffic control",
  "traffic control stripers": "striping and traffic control",
  "painters": "painting",
  "residential painters": "painting",
  "roofers": "roofing",
  "surveyors": "surveying",
  "ironworkers": "steel erection and ironwork",
  "sprinkler fitters (fire protection)": "fire sprinklers",
  "soft floor layers": "flooring",
  "residential soft floor layers": "flooring",
  "glaziers": "glazing",
  "residential glaziers": "glazing",
  "heat & frost insulators and asbestos workers": "mechanical insulation",
  "insulation applicators": "insulation",
  "residential insulation applicators": "insulation",
  "asbestos abatement workers": "abatement",
  "drywall applicator": "drywall",
  "residential drywall applicators": "drywall",
  "drywall tapers": "drywall",
  "residential drywall tapers": "drywall",
  "metal fabrication (in shop)": "metal fabrication",
  "elevator constructors": "elevators",
  "brick mason": "masonry",
  "stone masons": "masonry",
  "hod carriers & mason tenders": "masonry",
  "tile setters": "tile",
  "tile, marble & terrazzo finishers": "tile and terrazzo",
  "well drillers & irrigation pump installers": "well drilling",
  "playground & park equipment installers": "playground and park equipment",
  "pile driver": "pile driving",
  "building service employees": "building services",
};
export const normTrade = (t) => String(t || "").replace(/\s+/g, " ").trim();
export const tradeWords = (t) => TRADE_WORDS[normTrade(t).toLowerCase()] || normTrade(t).toLowerCase();

// Rows of h95x-vpyj (one per intent, trade and classification; or grouped per intent and trade) to a map of
// intent_id -> Map(trade -> workers).
export function tradesByIntent(rows) {
  const m = new Map();
  for (const r of rows) {
    const id = String(r.intent_id || "").trim();
    const t = normTrade(r.trade_name);
    if (!id || !t) continue;
    if (!m.has(id)) m.set(id, new Map());
    const w = Number(r.workers ?? r.work_qty_num);
    m.get(id).set(t, (m.get(id).get(t) || 0) + (Number.isFinite(w) && w > 0 ? w : 0));
  }
  return m;
}

// One company's filed trades: jobs (distinct projects) per trade, then workers, most first.
export function companyTrades(rows, byIntent) {
  const per = new Map();
  for (const r of rows) {
    const trades = byIntent.get(String(r.intent_id || "").trim());
    if (!trades) continue;
    for (const [t, w] of trades) {
      if (!per.has(t)) per.set(t, { trade: t, jobs: new Set(), workers: 0 });
      const e = per.get(t);
      e.jobs.add(r.project_id || r.intent_id);
      e.workers += w;
    }
  }
  return [...per.values()].map((e) => ({ trade: e.trade, jobs: e.jobs.size, workers: e.workers })).sort((a, b) => b.jobs - a.jobs || b.workers - a.workers || a.trade.localeCompare(b.trade));
}
const FREE_MAIL = /@(gmail|yahoo|hotmail|outlook|icloud|aol|msn|comcast|live|me|frontier|centurylink|q|att|sbcglobal|earthlink|proton(mail)?)\.[a-z.]+$/i;
const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[a-z]{2,}$/i;

// Scoring weights: a judgment about who feels the pay-app pain most, not a measurement. Revisit once replies
// and sign-ups tagged `from=outbound/wa-public-works` can be counted.
// A subcontract of $50,000 or more is usually billed monthly against a schedule of values with retainage held;
// a trade that files an intent for every $1,500 job (saw cutting, trucking, ready-mix) invoices per ticket instead.
export const WEIGHTS = { perJob: 1, jobCap: 10, payAppSized: 50000, perBig: 3, bigCap: 10, perGc: 2, gcCap: 5, recentDays: 90, recent: 4, lowerTier: 1, ticketJobs: 60, ticketShare: 0.1, ticket: -10 };

// Calendar days back from a YYYY-MM-DD date, in UTC (no local midnight, so no DST day lost).
export function daysBefore(ymd, n) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d - n)).toISOString().slice(0, 10);
}
const day = (s) => (s ? String(s).slice(0, 10) : "");
const up = (s) => String(s || "").trim().toUpperCase();
const csvCell = (v) => {
  let s = v === undefined || v === null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`; // a spreadsheet would run it as a formula
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (rows, cols) => [cols.join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\n") + "\n";

export function firstEmail(raw) {
  const e = String(raw || "").split(/[\s,;]+/).find((x) => EMAIL.test(x));
  return e ? e.toLowerCase() : "";
}
export const emailDomain = (e) => (e && !FREE_MAIL.test(e) ? e.split("@")[1] : "");

// Pick the registration that says most about the company now: active first, then the latest expiry.
export function bestLicense(rows) {
  const sorted = [...rows].sort((a, b) => (up(b.statuscode) === "A") - (up(a.statuscode) === "A") || day(b.licenseexpirationdate).localeCompare(day(a.licenseexpirationdate)));
  return sorted[0] || null;
}

// intents: rows of t9je-9qwa; licenses: rows of m8qx-ubtq; opts.today: YYYY-MM-DD (for the recency bonus).
export function buildProspects(intents, licenses, opts = {}) {
  const { minJobs = 2, includeIndividuals = false, suppress = new Set(), today = new Date().toISOString().slice(0, 10), trades = [] } = opts;
  const byIntent = trades instanceof Map ? trades : tradesByIntent(trades);
  const lic = new Map();
  for (const l of licenses) {
    const k = String(l.ubi || "").trim();
    if (!k) continue;
    if (!lic.has(k)) lic.set(k, []);
    lic.get(k).push(l);
  }
  const by = new Map();
  for (const r of intents) {
    const ubi = String(r.ubi || "").trim();
    if (!ubi || ubi === String(r.prime_ubi_number || "").trim()) continue; // the prime's own filing: not a sub
    if (!by.has(ubi)) by.set(ubi, { ubi, rows: [] });
    by.get(ubi).rows.push(r);
  }
  const kept = [];
  const dropped = { individual: 0, inactive: 0, noRegistration: 0, noEmail: 0, suppressed: 0, fewJobs: 0 };
  const recentCut = daysBefore(today, WEIGHTS.recentDays);
  for (const { ubi, rows } of by.values()) {
    const jobs = new Set(rows.map((r) => r.project_id || r.intent_id));
    if (jobs.size < minJobs) { dropped.fewJobs++; continue; }
    const l = bestLicense(lic.get(ubi) || []);
    if (!l) { dropped.noRegistration++; continue; }
    if (up(l.statuscode) !== "A") { dropped.inactive++; continue; }
    if (up(l.businesstypecode) === "I" && !includeIndividuals) { dropped.individual++; continue; }
    const latest = [...rows].sort((a, b) => day(b.application_received_date).localeCompare(day(a.application_received_date)))[0];
    const email = firstEmail(latest.email) || rows.map((r) => firstEmail(r.email)).find(Boolean) || "";
    if (!email) { dropped.noEmail++; continue; }
    const domain = email.split("@")[1];
    if (suppress.has(email) || suppress.has(domain) || suppress.has(ubi)) { dropped.suppressed++; continue; }
    const gcs = new Set(rows.map((r) => up(r.hiringcomapanyubi || r.prime_ubi_number)).filter(Boolean));
    const agencies = new Set(rows.map((r) => up(r.agencyname)).filter(Boolean));
    const lowerTier = rows.filter((r) => r.hiringcomapanyubi && String(r.hiringcomapanyubi).trim() !== String(r.prime_ubi_number || "").trim()).length;
    const last = day(latest.application_received_date);
    const amounts = rows.map((r) => Number(r.cntrct_amt)).filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
    const big = amounts.filter((n) => n >= WEIGHTS.payAppSized).length;
    const median = amounts.length ? amounts[Math.floor((amounts.length - 1) / 2)] : null;
    const why = [];
    let score = Math.min(jobs.size, WEIGHTS.jobCap) * WEIGHTS.perJob;
    why.push(`${jobs.size} public job${jobs.size === 1 ? "" : "s"} filed`);
    score += Math.min(big, WEIGHTS.bigCap) * WEIGHTS.perBig;
    if (big) why.push(`${big} subcontract${big === 1 ? "" : "s"} of $${WEIGHTS.payAppSized.toLocaleString("en-US")}+`);
    let ticket = false;
    if (jobs.size > WEIGHTS.ticketJobs && amounts.length && big / amounts.length < WEIGHTS.ticketShare) {
      score += WEIGHTS.ticket;
      ticket = true;
      why.push("many small jobs: likely billed per ticket, or a large firm");
    }
    score += Math.min(gcs.size, WEIGHTS.gcCap) * WEIGHTS.perGc;
    why.push(`hired by ${gcs.size} GC${gcs.size === 1 ? "" : "s"}`);
    if (last >= recentCut) { score += WEIGHTS.recent; why.push(`filed within ${WEIGHTS.recentDays} days`); }
    if (lowerTier) { score += WEIGHTS.lowerTier; why.push(`${lowerTier} as a lower tier`); }
    const registered = [l.specialtycode1desc, l.specialtycode2desc].filter((x) => x && up(x) !== "UNUSED").join(" / ");
    const filed = companyTrades(rows, byIntent);
    const main = filed[0] || null;
    if (main) why.push(`${main.trade} on ${main.jobs} of ${jobs.size} jobs`);
    kept.push({
      ubi,
      company: String(latest.companyname || l.businessname || "").trim(),
      email,
      free_mail: emailDomain(email) ? "" : "yes",
      website: emailDomain(email),
      phone: String(latest.phone || l.phonenumber || "").trim(),
      city: String(latest.companycity || l.city || "").trim(),
      state: String(latest.companystate || l.state || "WA").trim(),
      trade: main ? tradeWords(main.trade) : registered,
      main_trade: main ? main.trade : "",
      filed_trades: filed.slice(0, 3).map((t) => `${t.trade} (${t.jobs} job${t.jobs === 1 ? "" : "s"}, ${t.workers} worker${t.workers === 1 ? "" : "s"})`).join("; "),
      registered_trade: registered,
      entity: String(l.businesstypecodedesc || "").trim(),
      jobs: jobs.size,
      pay_app_sized: big,
      median_subcontract: median === null ? "" : Math.round(median),
      ticket_billing: ticket ? "likely" : "",
      gcs: gcs.size,
      agencies: agencies.size,
      last_filed: last,
      latest_job: [latest.contractname, latest.agencyname].filter(Boolean).join(" for "),
      latest_gc: String(latest.hiringcompanyname || latest.prime_company_name || "").trim(),
      score,
      why: why.join("; "),
      source: `${HOST}/resource/${INTENTS} intent ${latest.intent_id || ""}; ${HOST}/resource/${LICENSES} ubi ${ubi}${main ? `; ${HOST}/resource/${TRADES} by intent_id` : ""}`,
    });
  }
  // Equal scores: the smaller filer first (the product is for small subs; the score caps hide size).
  kept.sort((a, b) => b.score - a.score || a.jobs - b.jobs || a.company.localeCompare(b.company));
  kept.forEach((k, i) => { k.rank = i + 1; });
  return { prospects: kept, dropped, subs: by.size };
}

// The columns research.mjs reads first (its header aliases), then this list's own evidence.
export const COLUMNS = ["rank", "Company name", "Email", "Industry", "Country/Region", "Website", "Phone", "City", "State", "public_jobs", "main_trade", "filed_trades", "registered_trade", "pay_app_sized", "median_subcontract", "ticket_billing", "gcs", "agencies", "last_filed", "latest_job", "latest_gc", "entity", "free_mail", "score", "why", "source"];
export const csvRows = (prospects) => prospects.map((p) => ({ ...p, "Company name": p.company, Email: p.email, Industry: p.trade ? `Construction - ${p.trade}` : "Construction", "Country/Region": "US", Website: p.website, Phone: p.phone, City: p.city, State: p.state, public_jobs: p.jobs }));

// Counts only: safe to print in a log or paste into a committed report. No name, email, phone or UBI.
export function summarize({ prospects, dropped, subs }) {
  const count = (f) => {
    const m = new Map();
    for (const p of prospects) for (const k of [].concat(f(p))) m.set(k, (m.get(k) || 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
  };
  const bucket = (n, edges) => { for (const [lo, hi, label] of edges) if (n >= lo && n <= hi) return label; return "?"; };
  return {
    subs_filing: subs,
    kept: prospects.length,
    dropped,
    company_domain_email: prospects.filter((p) => p.website).length,
    by_registered_trade: count((p) => (p.registered_trade || "(none)").split(" / ")[0]).slice(0, 15),
    with_filed_trade: prospects.filter((p) => p.main_trade).length,
    by_filed_trade: count((p) => p.main_trade || "(none filed)").slice(0, 20),
    by_trade_words: count((p) => (p.main_trade ? tradeWords(p.main_trade) : "(none filed)")).slice(0, 20),
    by_jobs: count((p) => bucket(p.jobs, [[2, 2, "2"], [3, 5, "3-5"], [6, 10, "6-10"], [11, 25, "11-25"], [26, 1e9, "26+"]])),
    by_pay_app_sized: count((p) => bucket(p.pay_app_sized, [[0, 0, "0"], [1, 1, "1"], [2, 4, "2-4"], [5, 1e9, "5+"]])),
    likely_ticket_billing: prospects.filter((p) => p.ticket_billing).length,
    by_gcs: count((p) => bucket(p.gcs, [[1, 1, "1"], [2, 3, "2-3"], [4, 9, "4-9"], [10, 1e9, "10+"]])),
    by_city: count((p) => up(p.city) || "(none)").slice(0, 10),
  };
}

// Refuse to write the list into a git working tree: it holds business contacts as filed with the state.
export function insideRepo(path) {
  let d = dirname(resolve(path));
  for (;;) {
    if (existsSync(join(d, ".git"))) return d;
    const p = dirname(d);
    if (p === d) return "";
    d = p;
  }
}

async function soda(dataset, params, fetchImpl = fetch) {
  // A SoQL query to a public API from this CLI, not a share link a visitor's page builds.
  const u = new URL(`${HOST}/resource/${dataset}.json?${new URLSearchParams(params)}`);
  const headers = { Accept: "application/json" };
  if (process.env.SOCRATA_APP_TOKEN) headers["X-App-Token"] = process.env.SOCRATA_APP_TOKEN;
  for (let attempt = 1; ; attempt++) {
    let r;
    try {
      r = await fetchImpl(u, { headers });
      if (r.ok) return await r.json();
    } catch (e) {
      // A dropped connection mid-body (undici's "terminated") is worth another try; a refusal is not.
      if (attempt >= 4) throw new Error(`${dataset}: ${e.message}`);
      await new Promise((res) => setTimeout(res, 1500 * attempt));
      continue;
    }
    if (attempt >= 4 || (r.status < 500 && r.status !== 429)) throw new Error(`${dataset}: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
    await new Promise((res) => setTimeout(res, 1500 * attempt));
  }
}

const INTENT_FIELDS = "intent_id,project_id,ubi,companyname,email,phone,companycity,companystate,prime_ubi_number,prime_company_name,hiringcomapanyubi,hiringcompanyname,cntrct_amt,agencyname,contractname,application_received_date";
const LICENSE_FIELDS = "ubi,businessname,businesstypecode,businesstypecodedesc,specialtycode1desc,specialtycode2desc,statuscode,licenseexpirationdate,phonenumber,city,state";

// The trades filed on every intent from minId to maxId, grouped per intent and trade by the API (about 150,000
// detail rows for a year, about 30 pages grouped). Intent ids rise with filing, so the window's ids are a range.
export async function fetchTrades({ minId, maxId, fetchImpl = fetch, log = () => {} }) {
  const out = [];
  const page = 5000;
  for (let offset = 0; ; offset += page) {
    const rows = await soda(TRADES, { $select: "intent_id,trade_name,sum(work_qty_num) as workers", $where: `intent_id >= ${minId} AND intent_id <= ${maxId}`, $group: "intent_id,trade_name", $order: "intent_id,trade_name", $limit: String(page), $offset: String(offset) }, fetchImpl);
    out.push(...rows);
    log(`trades: ${out.length}`);
    if (rows.length < page) break;
  }
  return out;
}

export async function fetchAll({ since, fetchImpl = fetch, log = () => {} }) {
  const intents = [];
  const page = 5000; // larger pages get cut off by some proxies mid-body
  for (let offset = 0; ; offset += page) {
    const rows = await soda(INTENTS, { $select: INTENT_FIELDS, $where: `application_received_date >= '${since}T00:00:00' AND ubi IS NOT NULL`, $order: "intent_id", $limit: String(page), $offset: String(offset) }, fetchImpl);
    intents.push(...rows);
    log(`intents: ${intents.length}`);
    if (rows.length < page) break;
  }
  const ubis = [...new Set(intents.filter((r) => r.ubi !== r.prime_ubi_number).map((r) => String(r.ubi).trim()).filter((u) => /^\d{9}$/.test(u)))];
  const licenses = [];
  for (let i = 0; i < ubis.length; i += 150) {
    const batch = ubis.slice(i, i + 150);
    licenses.push(...(await soda(LICENSES, { $select: LICENSE_FIELDS, $where: `ubi in(${batch.map((u) => `'${u}'`).join(",")})`, $limit: "5000" }, fetchImpl)));
    log(`registrations: ${Math.min(i + 150, ubis.length)}/${ubis.length} companies`);
  }
  const ids = intents.map((r) => Number(r.intent_id)).filter((n) => Number.isInteger(n) && n > 0);
  let trades = [];
  if (ids.length) {
    let minId = ids[0], maxId = ids[0];
    for (const n of ids) { if (n < minId) minId = n; if (n > maxId) maxId = n; }
    trades = await fetchTrades({ minId, maxId, fetchImpl, log });
  }
  return { intents, licenses, trades };
}

export function parseArgs(argv) {
  const o = { days: 365, minJobs: 2, includeIndividuals: false, summary: false, out: "", suppress: "" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--out") o.out = argv[++i];
    else if (a === "--days") o.days = Number(argv[++i]);
    else if (a === "--min-jobs") o.minJobs = Number(argv[++i]);
    else if (a === "--suppress") o.suppress = argv[++i];
    else if (a === "--include-individuals") o.includeIndividuals = true;
    else if (a === "--summary") o.summary = true;
    else throw new Error(`unknown argument ${a}`);
  }
  if (!(o.days > 0) || !(o.minJobs >= 1)) throw new Error("--days and --min-jobs take positive numbers");
  if (!o.out && !o.summary) throw new Error("give --out <file outside the repository>, or --summary for counts only");
  if (o.out) o.out = o.out.replace(/^~(?=\/)/, homedir());
  return o;
}

export function readSuppress(path) {
  if (!path) return new Set();
  return new Set(readFileSync(path, "utf8").split(/\r?\n/).map((s) => s.trim().toLowerCase().replace(/^@/, "")).filter((s) => s && !s.startsWith("#")));
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.out) {
    const repo = insideRepo(o.out);
    if (repo) throw new Error(`refusing to write the list inside the git working tree at ${repo}: it holds business contacts; write it outside (e.g. ~/prospects/wa.csv)`);
  }
  const today = new Date().toISOString().slice(0, 10);
  const since = daysBefore(today, o.days);
  const data = await fetchAll({ since, log: (m) => process.stderr.write(`${m}\n`) });
  const result = buildProspects(data.intents, data.licenses, { minJobs: o.minJobs, includeIndividuals: o.includeIndividuals, suppress: readSuppress(o.suppress), today, trades: data.trades });
  if (o.out) {
    writeFileSync(o.out, toCsv(csvRows(result.prospects), COLUMNS));
    process.stderr.write(`wrote ${result.prospects.length} companies to ${o.out}\n`);
  }
  const s = summarize(result);
  process.stdout.write(`${JSON.stringify({ window: { since, until: today, days: o.days, min_jobs: o.minJobs }, intents_read: data.intents.length, trade_rows_read: data.trades.length, ...s }, null, 2)}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { process.stderr.write(`wa-public-works: ${e.message}\n`); process.exit(1); });
