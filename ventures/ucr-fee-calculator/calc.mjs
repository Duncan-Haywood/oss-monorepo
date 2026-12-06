// Unified Carrier Registration (UCR) annual fee, 49 U.S.C. 14504a. Pure arithmetic over what the user types in.
// Motor carriers, motor private carriers and freight forwarders pay by how many commercial motor vehicles they
// operate, in six brackets; brokers and leasing companies pay the lowest bracket whatever their size (49 CFR 367.50).
// The default table is the 2027-and-later schedule from FMCSA's final rule, 91 FR 56063 (FR Doc 2026-17893,
// published 2026-09-01, effective 2026-10-01). The fee table is an input so a visitor can correct it from ucr.gov.

// Comma-separated, with spreadsheet-style double quotes so an exported
// "$1,200" or "Smith, LLC" stays one field ("" inside quotes is a quote).
const splitCsvLine = (line) => {
  if (!line.includes('"')) return line.split(",").map((s) => s.trim());
  const out = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"' && cur.trim() === "") { quoted = true; cur = ""; }
    else if (ch === ",") { out.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
};

export const DEFAULT_FEES_TEXT = ["0-2: 55", "3-5: 167", "6-20: 333", "21-100: 1163", "101-1000: 5548", "1001+: 54165"].join("\n");
export const FEE_TABLE_LABEL = "2027 registration year schedule (verify against ucr.gov for the year you are filing)";
export const TYPES = ["motor-carrier", "private-carrier", "broker", "freight-forwarder", "leasing"];

const round2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;

export function parseFees(text) {
  const brackets = [];
  const errors = [];
  String(text ?? "").split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith("#")) return;
    const m = /^(\d+)\s*(?:-\s*(\d+)|(\+))\s*:\s*\$?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)$/.exec(line);
    if (!m) return errors.push(`Fee line ${i + 1}: use "min-max: fee" or "min+: fee".`);
    const min = Number(m[1]);
    const max = m[3] ? Infinity : Number(m[2]);
    if (max < min) return errors.push(`Fee line ${i + 1}: max is below min.`);
    brackets.push({ min, max, fee: Number(m[4].replace(/,/g, "")) });
  });
  brackets.sort((a, b) => a.min - b.min);
  for (let i = 1; i < brackets.length; i++) {
    if (brackets[i].min <= brackets[i - 1].max) errors.push(`Fee brackets ${span(brackets[i - 1])} and ${brackets[i].min}+ overlap.`);
  }
  for (let i = 1; i < brackets.length; i++) {
    const from = brackets[i - 1].max + 1;
    if (brackets[i].min > from) errors.push(`Fee table has a gap: no bracket covers ${from}-${brackets[i].min - 1} vehicles.`);
  }
  return { brackets, errors };
}

const span = (b) => (b.max === Infinity ? `${b.min}+` : `${b.min}-${b.max}`);

export function bracketFor(brackets, n) {
  return brackets.find((b) => n >= b.min && n <= b.max) ?? null;
}

// Parse "name, vehicles, type" lines (one per registrant: a carrier, or a broker with no trucks).
export function parseEntities(text) {
  const out = [];
  const errors = [];
  String(text ?? "").split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith("#")) return;
    const p = splitCsvLine(line);
    // An unquoted thousands separator ("A, 1,200, broker") splits the count into "1" and "200". No type is
    // three digits, so rejoin 3-digit fields onto a 1-3 digit count (quality audit 2026-11-12, defect 5).
    while (/^\d{1,3}(,\d{3})*$/.test(p[1] ?? "") && /^\d{3}$/.test(p[2] ?? "")) p.splice(1, 2, `${p[1]},${p[2]}`);
    if (p[1]) p[1] = p[1].replace(/^(\d{1,3}(?:,\d{3})+)$/, (m) => m.replace(/,/g, ""));
    const digits = (p[1] ?? "").replace(/[ _]/g, "");
    const n = /^\d+$/.test(digits) ? Number(digits) : NaN; // no hex, exponents, signs or decimals
    const type = (p[2] || "motor-carrier").toLowerCase().replace(/\s+/g, "-");
    if (!p[0] || !(p[1] ?? "") || !Number.isInteger(n) || n < 0) return errors.push(`Line ${i + 1}: need "name, number of vehicles, type".`);
    if (!TYPES.includes(type)) return errors.push(`Line ${i + 1}: type must be one of ${TYPES.join(", ")}.`);
    out.push({ name: p[0], n, type });
  });
  return { entities: out, errors };
}

export function plan(input) {
  const fees = parseFees(input.fees || DEFAULT_FEES_TEXT);
  if (fees.errors.length) return { error: fees.errors[0], errors: fees.errors };
  if (!fees.brackets.length) return { error: "The fee table is empty." };
  const { entities, errors } = parseEntities(input.entities);
  if (errors.length) return { error: errors[0], errors };
  if (!entities.length) return { error: "Add at least one registrant: name, number of vehicles, type." };

  const lowest = fees.brackets[0];
  const rows = entities.map((e) => {
    const lowestOnly = ["broker", "leasing"].includes(e.type);
    const effectiveN = lowestOnly ? lowest.min : e.n;
    const b = bracketFor(fees.brackets, effectiveN);
    if (!b) return { ...e, error: `No bracket covers ${effectiveN} vehicles.`, fee: 0 };
    const idx = fees.brackets.indexOf(b);
    const next = fees.brackets[idx + 1] ?? null;
    return {
      ...e, bracket: b, lowestOnly, fee: b.fee,
      perVehicle: e.n > 0 ? round2(b.fee / e.n) : null,
      toNext: !lowestOnly && next ? { at: next.min, extra: round2(next.fee - b.fee), headroom: b.max - e.n } : null,
    };
  });
  const bad = rows.find((r) => r.error);
  if (bad) return { error: bad.error };

  const total = round2(rows.reduce((s, r) => s + r.fee, 0));
  const advice = [`Estimated UCR fee: $${total.toFixed(2)} across ${rows.length} registrant${rows.length === 1 ? "" : "s"}.`];
  for (const r of rows) {
    if (r.lowestOnly) advice.push(`${r.name}: ${r.type.replace("-", " ")} registrants pay the lowest bracket ($${r.fee.toFixed(2)}) regardless of how many vehicles they arrange or lease.`);
    else if (r.toNext && r.toNext.headroom === 0) advice.push(`${r.name}: at ${r.n} vehicles you are at the top of the ${r.bracket.min}-${r.bracket.max} bracket; adding one vehicle moves the fee up $${r.toNext.extra.toFixed(2)}.`);
    else if (r.toNext) advice.push(`${r.name}: ${r.toNext.headroom} more vehicle${r.toNext.headroom === 1 ? "" : "s"} fit in this bracket before the fee rises $${r.toNext.extra.toFixed(2)}.`);
    if (r.perVehicle !== null && !r.lowestOnly) advice.push(`${r.name}: that is $${r.perVehicle.toFixed(2)} per vehicle.`);
  }
  // One company registered as both a carrier and a broker, forwarder or leasing company pays one UCR fee, in its
  // vehicle bracket; entering it on two lines counts it twice (quality audit 2026-11-12, defect 3).
  const byName = new Map();
  for (const r of rows) {
    const k = r.name.trim().toLowerCase();
    byName.set(k, [...(byName.get(k) ?? []), r]);
  }
  for (const group of byName.values()) {
    if (group.length < 2) continue;
    const top = group.reduce((a, b) => (b.fee > a.fee ? b : a));
    advice.push(`${group[0].name} appears on ${group.length} lines (${group.map((r) => r.type).join(", ")}). If it is one company with one registration, it pays one UCR fee, in the bracket for its vehicles ($${top.fee.toFixed(2)}), not one per activity: the total above counts it ${group.length} times.`);
  }
  const miles = Number(input.annualMiles);
  if (miles > 0) advice.push(`Spread over ${miles.toLocaleString("en-US")} miles that is about ${(total / miles * 100).toFixed(3)} cents per mile.`);
  advice.push("Registration for a year opens in October and the fee is due by December 31 for operations from January 1. Check your base state's UCR office for its own deadline and processing fee.");
  return { rows, total, advice };
}

export function sampleInput() {
  return {
    annualMiles: 120000,
    fees: DEFAULT_FEES_TEXT,
    entities: ["Haywood Hauling, 5, motor-carrier", "Prairie Freight Brokerage, 0, broker", "Ridge Lease Co, 12, leasing"].join("\n"),
  };
}

// A name starting =, +, - or @ runs as a formula when the CSV opens in Excel or Sheets (CSV injection), so it
// gets a leading apostrophe; plain numbers are left alone.
export function csvCell(c) {
  let s = String(c);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(r) {
  const head = "registrant,type,vehicles,bracket,fee,per_vehicle";
  const lines = r.rows.map((x) => [x.name, x.type, x.n, span(x.bracket), x.fee.toFixed(2), x.perVehicle === null ? "" : x.perVehicle.toFixed(2)].map(csvCell).join(","));
  return [head, ...lines, `total,,,,${r.total.toFixed(2)},`].join("\n") + "\n";
}
