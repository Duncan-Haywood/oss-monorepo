#!/usr/bin/env node
// Sales agent list source (CMMC Workspace outbound, part 1): an account list of small manufacturers that won
// Department of Defense contracts in the last year, built from USAspending.gov, the Treasury's public record of
// federal awards (no key, no login). These are the shops CMMC Workspace is built for: a DoD contract carries
// Federal Contract Information, so DFARS 252.204-7012/-7021 and the CMMC Level 1 self-assessment (or Level 2 when
// CUI flows down) apply to them, and most also answer ISO 9001 or AS9100 questions from primes.
//
// What this does, and what it never does:
// - It reads one official API (POST /api/v2/search/spending_by_award/) for contracts (award types A to D)
//   awarded by DoD to recipients typed "small business", in a list of manufacturing NAICS codes (machine shops,
//   precision turned parts, aircraft parts and the rest below; `--naics` replaces the list), and groups the
//   awards by the recipient's UEI.
// - It ranks companies by how many DoD awards they won, from how many buying commands, and how recently. The
//   weights are a judgment, written below, not a measured conversion rate.
// - It drops recipients outside the US and anyone on your suppression file (a UEI, a name or a domain per line).
// - USAspending carries no email or website, so those columns stay empty: it guesses no address and reads no
//   website. A person fills the contact (the company's site, a call), and only then does a draft go out.
// - It writes the list only to a path OUTSIDE this repository (company names and addresses as filed with the
//   government), and `--summary` prints counts only, never a name.
// - It sends nothing. The CSV's headers are the ones `ventures/sales-agent/research.mjs` reads (Company name,
//   Email, Industry, Country/Region, Website); sending is a person's step under CAN-SPAM.
//
// Usage:
//   node dod-small-shops.mjs --out ~/prospects/dod.csv [--days 365] [--naics 332710,336413] [--suppress file]
//                            [--summary]
import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { homedir } from "node:os";
import { pathToFileURL } from "node:url";

export const API = "https://api.usaspending.gov/api/v2/search/spending_by_award/";
export const AWARD_PAGE = "https://www.usaspending.gov/award/";

// The manufacturing NAICS codes a small defense or aerospace job shop files under, with the words a first line
// would use. A judgment about who CMMC Workspace's ISO 9001 + CMMC pairing fits; `--naics` overrides it.
export const NAICS_WORDS = {
  "332710": "machine shop",
  "332721": "precision turned parts",
  "332811": "heat treating",
  "332812": "metal coating and finishing",
  "332813": "plating and anodizing",
  "332999": "fabricated metal parts",
  "336413": "aircraft parts and assemblies",
  "333514": "tool and die",
  "332312": "structural metal fabrication",
  "332119": "metal stamping and forging",
};
export const DEFAULT_NAICS = Object.keys(NAICS_WORDS);
export const naicsWords = (code) => NAICS_WORDS[code] || `NAICS ${code}`;

// Scoring weights: a judgment about who most needs a CMMC and quality workspace now, not a measurement. Revisit
// once replies and sign-ups tagged `from=outbound/dod-small-shops` can be counted.
// More awards, more contracts carrying the CMMC clause; more buying commands (Army, Navy, Air Force, DLA), more
// primes and contracting officers asking for the SPRS score. A recipient with hundreds of awards in a year is
// usually a parts distributor or a larger firm, not the 10-to-100-person shop the product is priced for.
// Recency is 180 days, not 90: DoD publishes its contract actions to FPDS (and so USAspending) 90 days late, so
// a 90-day window would hold almost nothing.
export const WEIGHTS = { perAward: 1, awardCap: 10, perAgency: 2, agencyCap: 4, recentDays: 180, recent: 4, sizable: 25000, perSizable: 1, sizableCap: 5, bulkAwards: 200, bulk: -8 };

export function daysBefore(ymd, n) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d - n)).toISOString().slice(0, 10);
}
const day = (s) => (s ? String(s).slice(0, 10) : "");
// When the award was made: the base obligation date (the performance start can lie a year ahead).
export const awardDate = (a) => day(a["Base Obligation Date"] || a["Start Date"]);
const up = (s) => String(s || "").replace(/\s+/g, " ").trim().toUpperCase();
const csvCell = (v) => {
  let s = v === undefined || v === null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`; // a spreadsheet would run it as a formula
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (rows, cols) => [cols.join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\n") + "\n";

// awards: rows of spending_by_award with FIELDS below; opts.today: YYYY-MM-DD.
export function buildProspects(awards, opts = {}) {
  const { suppress = new Set(), today = new Date().toISOString().slice(0, 10) } = opts;
  const by = new Map();
  const seen = new Set();
  const dropped = { noUei: 0, foreign: 0, suppressed: 0 };
  for (const a of awards) {
    const key = a.generated_internal_id || a["Award ID"];
    if (key && seen.has(key)) continue; // the same award listed under two NAICS queries
    if (key) seen.add(key);
    const uei = up(a["Recipient UEI"]);
    if (!uei) { dropped.noUei++; continue; }
    if (!by.has(uei)) by.set(uei, []);
    by.get(uei).push(a);
  }
  const kept = [];
  const recentCut = daysBefore(today, WEIGHTS.recentDays);
  for (const [uei, rows] of by) {
    const latest = [...rows].sort((x, y) => awardDate(y).localeCompare(awardDate(x)))[0];
    const loc = latest["Recipient Location"] || {};
    if (loc.location_country_code && up(loc.location_country_code) !== "USA") { dropped.foreign++; continue; }
    const name = String(latest["Recipient Name"] || "").trim();
    if (suppress.has(uei.toLowerCase()) || suppress.has(name.toLowerCase())) { dropped.suppressed++; continue; }
    const agencies = new Set(rows.map((r) => String(r["Awarding Sub Agency"] || "").trim()).filter(Boolean));
    const naics = new Map();
    for (const r of rows) { const c = r.NAICS?.code; if (c) naics.set(c, (naics.get(c) || 0) + 1); }
    const mainNaics = [...naics.entries()].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0]?.[0] || "";
    const amounts = rows.map((r) => Number(r["Award Amount"])).filter((n) => Number.isFinite(n));
    const total = amounts.reduce((s, n) => s + Math.max(0, n), 0);
    const sizable = amounts.filter((n) => n >= WEIGHTS.sizable).length;
    const last = awardDate(latest);
    const why = [];
    let score = Math.min(rows.length, WEIGHTS.awardCap) * WEIGHTS.perAward;
    why.push(`${rows.length} DoD award${rows.length === 1 ? "" : "s"} with an action in the window`);
    score += Math.min(agencies.size, WEIGHTS.agencyCap) * WEIGHTS.perAgency;
    why.push(`from ${agencies.size} buying command${agencies.size === 1 ? "" : "s"}`);
    score += Math.min(sizable, WEIGHTS.sizableCap) * WEIGHTS.perSizable;
    if (sizable) why.push(`${sizable} of $${WEIGHTS.sizable.toLocaleString("en-US")}+`);
    if (last >= recentCut) { score += WEIGHTS.recent; why.push(`awarded within ${WEIGHTS.recentDays} days`); }
    let bulk = false;
    if (rows.length >= WEIGHTS.bulkAwards) { score += WEIGHTS.bulk; bulk = true; why.push("hundreds of awards: likely a distributor or a larger firm"); }
    kept.push({
      uei,
      company: name,
      city: String(loc.city_name || "").trim(),
      state: String(loc.state_code || "").trim(),
      zip: String(loc.zip5 || "").trim(),
      main_naics: mainNaics,
      trade: mainNaics ? naicsWords(mainNaics) : "",
      naics: [...naics.keys()].sort().join(" "),
      awards: rows.length,
      sizable,
      total_obligated: Math.round(total),
      agencies: [...agencies].sort().join("; "),
      agency_count: agencies.size,
      last_award: last,
      latest_award: `${String(latest.Description || "").replace(/\s+/g, " ").trim().slice(0, 140)} (${latest["Award ID"] || ""})`,
      bulk: bulk ? "likely" : "",
      score,
      why: why.join("; "),
      source: latest.generated_internal_id ? `${AWARD_PAGE}${latest.generated_internal_id}` : API,
    });
  }
  // Equal scores: the smaller recipient first (the product is for small shops; the caps hide size).
  kept.sort((a, b) => b.score - a.score || a.awards - b.awards || a.company.localeCompare(b.company));
  kept.forEach((k, i) => { k.rank = i + 1; });
  return { prospects: kept, dropped, recipients: by.size, awards: seen.size || awards.length };
}

export const COLUMNS = ["rank", "Company name", "Email", "Industry", "Country/Region", "Website", "City", "State", "Zip", "uei", "main_naics", "naics", "dod_awards", "sizable_awards", "total_obligated", "buying_commands", "last_award", "latest_award", "likely_distributor", "score", "why", "source"];
export const csvRows = (prospects) => prospects.map((p) => ({ ...p, "Company name": p.company, Email: "", Industry: p.trade ? `Manufacturing - ${p.trade}` : "Manufacturing", "Country/Region": "US", Website: "", City: p.city, State: p.state, Zip: p.zip, dod_awards: p.awards, sizable_awards: p.sizable, buying_commands: p.agencies, likely_distributor: p.bulk }));

// Counts only: safe to print in a log or paste into a committed report. No name, address or UEI.
export function summarize({ prospects, dropped, recipients, awards }) {
  const count = (f) => {
    const m = new Map();
    for (const p of prospects) for (const k of [].concat(f(p))) m.set(k, (m.get(k) || 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
  };
  const bucket = (n, edges) => { for (const [lo, hi, label] of edges) if (n >= lo && n <= hi) return label; return "?"; };
  return {
    awards_read: awards,
    recipients,
    kept: prospects.length,
    dropped,
    likely_distributors: prospects.filter((p) => p.bulk).length,
    awarded_within_recent_days: prospects.filter((p) => p.why.includes(`awarded within ${WEIGHTS.recentDays} days`)).length,
    by_last_award_quarter: count((p) => (p.last_award ? `${p.last_award.slice(0, 4)}-Q${Math.ceil(Number(p.last_award.slice(5, 7)) / 3)}` : "(none)")).sort((x, y) => String(y[0]).localeCompare(String(x[0]))),
    by_main_naics: count((p) => `${p.main_naics} ${naicsWords(p.main_naics)}`),
    by_awards: count((p) => bucket(p.awards, [[1, 1, "1"], [2, 3, "2-3"], [4, 9, "4-9"], [10, 49, "10-49"], [50, 199, "50-199"], [200, 1e9, "200+"]])),
    by_buying_commands: count((p) => String(p.agency_count)),
    by_command: count((p) => p.agencies.split("; ").filter(Boolean)),
    by_total_obligated: count((p) => bucket(p.total_obligated, [[0, 24999, "under $25k"], [25000, 249999, "$25k-$250k"], [250000, 999999, "$250k-$1M"], [1000000, 1e15, "$1M+"]])),
    by_state: count((p) => p.state || "(none)").slice(0, 15),
  };
}

export function insideRepo(path) {
  let d = dirname(resolve(path));
  for (;;) {
    if (existsSync(join(d, ".git"))) return d;
    const p = dirname(d);
    if (p === d) return "";
    d = p;
  }
}

export const FIELDS = ["Award ID", "Recipient Name", "Recipient UEI", "Award Amount", "Base Obligation Date", "Start Date", "Awarding Sub Agency", "Description", "NAICS", "Recipient Location"];

export const COUNT_API = "https://api.usaspending.gov/api/v2/search/spending_by_award_count/";
// spending_by_award stops after 10,000 records for one query (page 100 of 100): a code and window with more is
// read in halves of the window until each half fits (aircraft parts, 336413, has about 23,500 a year).
export const RECORD_CAP = 10000;

async function post(body, fetchImpl, url = API) {
  for (let attempt = 1; ; attempt++) {
    let r;
    try {
      r = await fetchImpl(url, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body) });
      if (r.ok) return await r.json();
    } catch (e) {
      if (attempt >= 4) throw new Error(`usaspending: ${e.message}`);
      await new Promise((res) => setTimeout(res, 1500 * attempt));
      continue;
    }
    if (attempt >= 4 || (r.status < 500 && r.status !== 429)) throw new Error(`usaspending: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
    await new Promise((res) => setTimeout(res, 1500 * attempt));
  }
}

export function query({ since, until, naics, page }) {
  return {
    filters: {
      award_type_codes: ["A", "B", "C", "D"],
      time_period: [{ start_date: since, end_date: until }],
      agencies: [{ type: "awarding", tier: "toptier", name: "Department of Defense" }],
      naics_codes: { require: [naics] },
      recipient_type_names: ["small_business"],
    },
    fields: FIELDS,
    limit: 100,
    page,
    sort: "Award ID",
    order: "asc",
  };
}

const ymdDays = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);
const addDays = (ymd, n) => daysBefore(ymd, -n);

// The window [since, until] split until each piece's count is under the cap: [[since, until], ...].
export async function windows({ since, until, naics, fetchImpl = fetch, cap = RECORD_CAP }) {
  const { filters } = query({ since, until, naics, page: 1 });
  const d = await post({ filters }, fetchImpl, COUNT_API);
  const count = Number(d?.results?.contracts ?? 0);
  const span = ymdDays(since, until);
  if (count < cap || span < 1) return [[since, until]];
  const mid = addDays(since, Math.floor(span / 2));
  return [...(await windows({ since, until: mid, naics, fetchImpl, cap })), ...(await windows({ since: addDays(mid, 1), until, naics, fetchImpl, cap }))];
}

export async function fetchAll({ since, until, naics = DEFAULT_NAICS, fetchImpl = fetch, log = () => {}, cap = RECORD_CAP }) {
  const out = [];
  for (const code of naics) {
    let n = 0;
    const parts = await windows({ since, until, naics: code, fetchImpl, cap });
    for (const [a, b] of parts) {
      for (let page = 1; ; page++) {
        const d = await post(query({ since: a, until: b, naics: code, page }), fetchImpl);
        const rows = d.results || [];
        out.push(...rows);
        n += rows.length;
        if (!d.page_metadata?.hasNext || !rows.length) break;
        if (page % 25 === 0) log(`${code}: ${n}`);
      }
    }
    log(`${code} ${naicsWords(code)}: ${n} award rows${parts.length > 1 ? ` in ${parts.length} windows` : ""}`);
  }
  return out;
}

export function parseArgs(argv) {
  const o = { days: 365, naics: DEFAULT_NAICS, summary: false, out: "", suppress: "" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--out") o.out = argv[++i];
    else if (a === "--days") o.days = Number(argv[++i]);
    else if (a === "--naics") o.naics = String(argv[++i] || "").split(",").map((s) => s.trim()).filter(Boolean);
    else if (a === "--suppress") o.suppress = argv[++i];
    else if (a === "--summary") o.summary = true;
    else throw new Error(`unknown argument ${a}`);
  }
  if (!(o.days > 0)) throw new Error("--days takes a positive number");
  if (!o.naics.length || o.naics.some((c) => !/^\d{6}$/.test(c))) throw new Error("--naics takes six-digit codes, comma separated");
  if (!o.out && !o.summary) throw new Error("give --out <file outside the repository>, or --summary for counts only");
  if (o.out) o.out = o.out.replace(/^~(?=\/)/, homedir());
  return o;
}

export function readSuppress(path) {
  if (!path) return new Set();
  return new Set(readFileSync(path, "utf8").split(/\r?\n/).map((s) => s.trim().toLowerCase()).filter((s) => s && !s.startsWith("#")));
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.out) {
    const repo = insideRepo(o.out);
    if (repo) throw new Error(`refusing to write the list inside the git working tree at ${repo}; write it outside (e.g. ~/prospects/dod.csv)`);
  }
  const until = new Date().toISOString().slice(0, 10);
  const since = daysBefore(until, o.days);
  const awards = await fetchAll({ since, until, naics: o.naics, log: (m) => process.stderr.write(`${m}\n`) });
  const result = buildProspects(awards, { suppress: readSuppress(o.suppress), today: until });
  if (o.out) {
    writeFileSync(o.out, toCsv(csvRows(result.prospects), COLUMNS));
    process.stderr.write(`wrote ${result.prospects.length} companies to ${o.out}\n`);
  }
  process.stdout.write(`${JSON.stringify({ window: { since, until, days: o.days }, naics: o.naics, ...summarize(result) }, null, 2)}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { process.stderr.write(`dod-small-shops: ${e.message}\n`); process.exit(1); });
