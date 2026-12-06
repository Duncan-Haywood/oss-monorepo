// One tested parser for what people type or upload into a venture: amounts, dates and CSV.
//
// The 2026-11-10 quality audits counted 133 input-handling defects in 901 (P131): a blank field silently
// replaced by the example value, "1,200" read as 1, a quoted CSV field split on its comma, a date assumed
// to be month-first. The same bug recurred across calculators because each venture carries its own copy of
// `parseAmount`/`parseNumber`/`parseNum`/`toNumber` (132 exported copies on 2026-12-06). This module is the
// one copy with tests; a venture imports it (or vendors this file unchanged) instead of writing another.
//
// Every parser returns `{ value, error }` rather than a bare number, so a blank or unreadable field is an
// error the page has to show, never a 0 or a default it can fall back to without saying so.
//
//   import { parseAmount, parseDate, parseCsv } from "../../platform/inputs/parse.mjs";
//   parseAmount("$1,200.50")                 -> { value: 1200.5, error: null }
//   parseAmount("")                          -> { value: null, error: "required" }
//   parseAmount("1.200,50", { decimal: "," }) -> { value: 1200.5, error: null }
//   parseDate("03/04/2026", "DMY")           -> { value: "2026-04-03", error: null }
//   parseCsv('a,"b, c"\n1,2')                -> { rows: [["a", "b, c"], ["1", "2"]], error: null }
//
// `checkNumberParser(fn)` runs a venture's own copy against the cases those audits found, and
//   node platform/inputs/parse.mjs --sweep [--json] [slug ...]
// runs it over every venture copy and prints how many read each case wrongly (a report, exit 0; `--fail`
// exits 1 on any finding).

const CURRENCY = /^(?:[A-Z]{3}\s*)|(?:\s*[A-Z]{3})$|[$€£¥₹]|US\$|C\$|A\$/g;
const SPACES = /[\s   ]/g;
const MINUS = /^[-−–—]/;

/**
 * Parse an amount as a person types it or an export writes it.
 * @param {unknown} text
 * @param {{ decimal?: "." | "," | "auto", required?: boolean, percent?: boolean }} [opts]
 *   decimal: which mark is the decimal point ("." by default). "auto" reads a comma followed by one or two
 *   final digits as a decimal comma, and a comma or dot followed by exactly three digits as grouping.
 *   required: a blank is an error (default true); with false a blank gives { value: null, error: null }.
 *   percent: allow a trailing "%" (the value is returned as written: "7.5%" -> 7.5).
 * @returns {{ value: number | null, error: string | null }}
 */
export function parseAmount(text, opts = {}) {
  const { decimal = ".", required = true, percent = false } = opts;
  if (typeof text === "number") return Number.isFinite(text) ? ok(text) : bad("not a number");
  let t = String(text ?? "").trim();
  if (t === "") return required ? bad("required") : ok(null);
  if (percent && t.endsWith("%")) t = t.slice(0, -1).trim();
  let neg = false;
  const paren = t.match(/^\((.*)\)$/);
  if (paren) { neg = true; t = paren[1].trim(); }
  t = t.replace(CURRENCY, "").trim();
  if (MINUS.test(t)) { neg = !neg; t = t.slice(1); } else if (t.startsWith("+")) t = t.slice(1);
  t = t.replace(CURRENCY, "").replace(SPACES, "");
  if (t === "") return bad("not a number");
  const dec = decimal === "auto" ? guessDecimal(t) : decimal;
  if (dec !== "." && dec !== ",") return bad(`unknown decimal mark ${JSON.stringify(decimal)}`);
  const group = dec === "." ? "," : ".";
  const g = group === "." ? "\\." : ",";
  const d = dec === "." ? "\\." : ",";
  // Grouping is accepted only where it is well formed: 1,200 and 12,345,678, never 1,2 or 12,00,0.
  const grouped = new RegExp(`^\\d{1,3}(?:${g}\\d{3})+(?:${d}\\d+)?$`);
  const plain = new RegExp(`^(?:\\d+(?:${d}\\d*)?|${d}\\d+)$`);
  if (grouped.test(t)) t = t.split(group).join("");
  else if (!plain.test(t)) return bad(t.includes(group) ? `misplaced ${group === "," ? "comma" : "dot"}` : "not a number");
  const n = Number(dec === "," ? t.replace(",", ".") : t);
  if (!Number.isFinite(n)) return bad("not a number");
  return ok(neg ? (n === 0 ? 0 : -n) : n);
}

function guessDecimal(t) {
  const lastDot = t.lastIndexOf("."), lastComma = t.lastIndexOf(",");
  if (lastDot >= 0 && lastComma >= 0) return lastComma > lastDot ? "," : ".";
  if (lastComma >= 0) return /,\d{1,2}$/.test(t) && !/,\d{3}/.test(t.slice(0, lastComma + 1)) ? "," : ".";
  if (lastDot >= 0 && /^\d{1,3}(?:\.\d{3}){2,}$/.test(t)) return ",";
  return ".";
}

const ORDERS = { YMD: [0, 1, 2], MDY: [2, 0, 1], DMY: [2, 1, 0] };
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };

/**
 * Parse a calendar date. ISO dates (2026-04-03) and dates with a month name ("3 Apr 2026", "Apr 3, 2026")
 * need no order; numeric dates like 03/04/2026 need one, because guessing is how a European export's
 * 3 April becomes 4 March. Use detectDateOrder() on a whole column to pick it.
 * @param {unknown} text
 * @param {"YMD" | "MDY" | "DMY" | null} [order]
 * @returns {{ value: string | null, error: string | null }}  value is "YYYY-MM-DD"
 */
export function parseDate(text, order = null) {
  const t = String(text ?? "").trim();
  if (t === "") return bad("required");
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/);
  if (m) return ymd(+m[1], +m[2], +m[3]);
  m = t.match(/^(\d{1,2})[\s-]+([A-Za-z]{3,9})\.?[\s,-]+(\d{4})$/);
  if (m) return named(+m[3], m[2], +m[1]);
  m = t.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/);
  if (m) return named(+m[3], m[1], +m[2]);
  m = t.match(/^(\d{1,4})[/.\-](\d{1,2})[/.\-](\d{1,4})$/);
  if (!m) return bad("not a date");
  if (!order) return bad("date order needed (YMD, MDY or DMY)");
  const idx = ORDERS[order];
  if (!idx) return bad(`unknown date order ${JSON.stringify(order)}`);
  const parts = [m[1], m[2], m[3]];
  const year = parts[idx[0]], month = +parts[idx[1]], day = +parts[idx[2]];
  if (year.length !== 4) return bad("year must have four digits");
  return ymd(+year, month, day);
}

/**
 * Pick the date order a column of numeric dates was written in, from the values that can only be read one
 * way (a first or second part above 12). Returns null when the column never says, so the page can ask.
 * @param {unknown[]} values
 * @returns {"YMD" | "MDY" | "DMY" | null}
 */
export function detectDateOrder(values) {
  let mdy = false, dmy = false, ymdSeen = false;
  for (const v of values) {
    const m = String(v ?? "").trim().match(/^(\d{1,4})[/.\-](\d{1,2})[/.\-](\d{1,4})$/);
    if (!m) continue;
    if (m[1].length === 4) { ymdSeen = true; continue; }
    const a = +m[1], b = +m[2];
    if (a > 12 && b <= 12) dmy = true;
    if (b > 12 && a <= 12) mdy = true;
  }
  if (ymdSeen && !mdy && !dmy) return "YMD";
  if (mdy === dmy) return null;
  return mdy ? "MDY" : "DMY";
}

function named(y, word, d) {
  const w = word.toLowerCase();
  const mo = MONTHS[w.slice(0, 4)] ?? MONTHS[w.slice(0, 3)];
  return mo ? ymd(y, mo, d) : bad("unknown month");
}

function ymd(y, mo, d) {
  if (!(mo >= 1 && mo <= 12)) return bad("month out of range");
  const days = [31, (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (!(d >= 1 && d <= days[mo - 1])) return bad("day out of range");
  return ok(`${String(y).padStart(4, "0")}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
}

/**
 * Parse CSV (RFC 4180): quoted fields keep their delimiters and line breaks, "" is a quote, a leading byte
 * order mark is dropped, and CRLF, LF or CR all end a row. The delimiter is guessed from the first line
 * (comma, semicolon, tab or pipe, outside quotes) unless given.
 * @param {string} text
 * @param {{ delimiter?: string }} [opts]
 * @returns {{ rows: string[][], delimiter: string, error: string | null }}
 */
export function parseCsv(text, opts = {}) {
  let s = String(text ?? "");
  if (s.charCodeAt(0) === 0xfeff) s = s.slice(1);
  const delim = opts.delimiter ?? guessDelimiter(s);
  const rows = [];
  let row = [], field = "", inQuotes = false, quotedAt = -1, line = 1;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQuotes) {
      if (c === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else { if (c === "\n") line++; field += c; }
    } else if (c === '"' && field === "") { inQuotes = true; quotedAt = line; }
    else if (c === delim) { row.push(field); field = ""; }
    else if (c === "\r" || c === "\n") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = ""; line++;
    } else field += c;
  }
  if (inQuotes) return { rows, delimiter: delim, error: `unclosed quote starting on line ${quotedAt}` };
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return { rows, delimiter: delim, error: null };
}

function guessDelimiter(s) {
  const counts = { ",": 0, ";": 0, "\t": 0, "|": 0 };
  let q = false;
  for (const c of s) {
    if (c === '"') q = !q;
    else if (!q && (c === "\n" || c === "\r")) break;
    else if (!q && c in counts) counts[c]++;
  }
  return Object.entries(counts).reduce((best, e) => (e[1] > best[1] ? e : best), [",", 0])[0];
}

const ok = (value) => ({ value, error: null });
const bad = (error) => ({ value: null, error });

// ---- Contract for a venture's own copy -------------------------------------------------------------------

const finite = (x) => typeof x === "number" && Number.isFinite(x);

/** Cases the audits found broken, stated relative to the copy's own reading of "1200", so a copy that
 *  returns cents or a fraction for percent still passes when it is consistent. */
export const NUMBER_CASES = [
  ["thousands comma", "1,200", (f) => same(f("1,200"), f("1200"))],
  ["thousands comma with cents", "1,234.56", (f) => same(f("1,234.56"), f("1234.56"))],
  ["surrounding spaces", " 1200 ", (f) => same(f(" 1200 "), f("1200"))],
  ["currency symbol", "$1,200", (f) => same(f("$1,200"), f("1200"))],
  ["minus sign", "-1200", (f) => finite(f("1200")) && same(f("-1200"), -f("1200"))],
  ["blank is not a number", "", (f) => !finite(f(""))],
  ["words are not a number", "abc", (f) => !finite(f("abc"))],
  ["trailing junk is not a number", "12abc", (f) => !finite(f("12abc"))],
];

function same(a, b) { return finite(a) && finite(b) && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)); }

/** Run a venture's parse function against NUMBER_CASES. A thrown error counts as "not a number".
 *  @returns {{ case: string, input: string, got: unknown }[]} the cases it reads wrongly */
export function checkNumberParser(fn) {
  const f = (x) => {
    try {
      const r = fn(x);
      return r && typeof r === "object" && "value" in r ? r.value : r;
    } catch { return undefined; }
  };
  return NUMBER_CASES.filter(([, , pass]) => !pass(f)).map(([name, input]) => ({ case: name, input, got: f(input) }));
}

// ---- CLI sweep over the venture copies --------------------------------------------------------------------

const PARSER_NAMES = ["parseAmount", "parseNumber", "parseNum", "toNumber"];

async function sweep(argv) {
  const { readdirSync, readFileSync, statSync } = await import("node:fs");
  const { join, resolve, dirname } = await import("node:path");
  const { fileURLToPath, pathToFileURL } = await import("node:url");
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "ventures");
  const only = argv.filter((a) => !a.startsWith("--"));
  const json = argv.includes("--json");
  const exportRe = new RegExp(`^export (?:async )?function (${PARSER_NAMES.join("|")})\\(`, "m");
  const copies = [];
  for (const slug of readdirSync(root).sort()) {
    if (only.length && !only.includes(slug)) continue;
    const dir = join(root, slug);
    if (!statSync(dir).isDirectory()) continue;
    const stack = [dir];
    while (stack.length) {
      const d = stack.pop();
      for (const e of readdirSync(d, { withFileTypes: true })) {
        if (e.name === "node_modules" || e.name.startsWith(".")) continue;
        const p = join(d, e.name);
        if (e.isDirectory()) { if (d === dir) stack.push(p); continue; }
        if (!/\.m?js$/.test(e.name) || /\.test\.m?js$|^test_/.test(e.name)) continue;
        const src = readFileSync(p, "utf8");
        if (!exportRe.test(src)) continue;
        for (const name of PARSER_NAMES) {
          if (new RegExp(`^export (?:async )?function ${name}\\(`, "m").test(src)) copies.push({ slug, file: p.slice(root.length + 1), name });
        }
      }
    }
  }
  const results = [];
  for (const c of copies) {
    let mod;
    try { mod = await import(pathToFileURL(join(root, c.file)).href); } catch (e) { results.push({ ...c, error: `import failed: ${e.message.split("\n")[0]}` }); continue; }
    if (typeof mod[c.name] !== "function") continue;
    let plain;
    try { plain = mod[c.name]("1200"); } catch { plain = undefined; }
    if (plain && typeof plain === "object" && "value" in plain) plain = plain.value;
    // A copy that returns an object or a BigInt for "1200" has its own contract: name it, do not judge it.
    if (!finite(plain)) { results.push({ ...c, error: "returns no plain number for \"1200\"" }); continue; }
    results.push({ ...c, findings: checkNumberParser(mod[c.name]) });
  }
  const byCase = Object.fromEntries(NUMBER_CASES.map(([n]) => [n, 0]));
  for (const r of results) for (const f of r.findings ?? []) byCase[f.case]++;
  const failing = results.filter((r) => r.findings?.length);
  const checked = results.filter((r) => r.findings);
  if (json) console.log(JSON.stringify({ copies: checked.length, failing: failing.length, byCase, results },
    (k, x) => (typeof x === "bigint" || (typeof x === "number" && !Number.isFinite(x)) ? String(x) : x), 1));
  else {
    console.log(`${checked.length} venture parser copies checked; ${failing.length} read at least one case wrongly.`);
    for (const [n, k] of Object.entries(byCase)) console.log(`  ${String(k).padStart(4)}  ${n}`);
    for (const r of results.filter((x) => x.error)) console.log(`  skipped ${r.file}: ${r.error}`);
  }
  return failing.length;
}

if (typeof process !== "undefined" && process.argv?.[1] && process.argv.includes("--sweep")) {
  // node:url is loaded only here, so a page that vendors this file never asks the browser for it.
  const { pathToFileURL } = await import("node:url");
  if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    const n = await sweep(process.argv.slice(2));
    process.exitCode = n && process.argv.includes("--fail") ? 1 : 0;
  }
}
