// Mobilization billing: how much of a subcontract's mobilization line each pay application may
// bill, when the contract pays mobilization in steps tied to how much of the base work is earned,
// caps it before the final payment, or both. Pure functions, no I/O. Money is integer cents.
//
// Per pay application:
//   earned %     = base work completed (and stored) to date, mobilization left out
//                  / the basis (the original contract sum, or that sum less mobilization; the
//                  contract says which)
//   step %       = the highest step whose earned threshold has been reached (0 before the first);
//                  with no steps typed, mobilization is payable in full from the first pay app
//   allowed      = mobilization x step %, rounded to the cent, then held to the cap (a percentage of
//                  the original contract sum) until the pay application marked final, which allows
//                  the whole line
//   this period  = allowed now - allowed on the pay application before
// Steps, cap, basis and what counts as "earned" are set by each contract; the user types them in.

// csvCell (colog.mjs) is the formula-injection guard: a cell starting =, +, -, @, tab or CR gets an apostrophe.
import { parseCsv, parseMoney, dollars, csvCell } from "./colog.mjs";

const HEADERS = {
  app: /^(pay app|pay app no\.?|pay app #|application|application no\.?|app|no\.?|#|period|pay application)$/,
  work: /^(work to date|base work to date|completed to date|work completed to date|earned to date|completed and stored to date|total completed and stored|work completed)$/,
  billed: /^(mobilization billed|mobilization billed to date|mob billed|billed mobilization|mobilization to date|billed to date|billed)$/,
  final: /^(final|final pay app|is final|last)$/,
};
const YES = /^(yes|y|x|final|true|1)$/i;
const NO = /^(no|n|false|0|)$/i;

function mapHeaders(row) {
  const idx = {};
  row.forEach((h, i) => {
    const t = String(h).trim().toLowerCase().replace(/\s+/g, " ");
    for (const [k, re] of Object.entries(HEADERS)) if (idx[k] == null && re.test(t)) { idx[k] = i; break; }
  });
  return idx;
}

// "10", "10%" and "10 %" read as 0.10; blank is null-as-blank (undefined); anything else, or over 100, is null.
export function readPct(s) {
  const t = String(s ?? "").trim().replace(/\s*%$/, "");
  if (t === "") return undefined;
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const v = Number(t) / 100;
  return v > 1 ? null : v;
}

/**
 * Steps, one per line: "earned %, mobilization %" (comma, tab, colon, "->" or "=" between them).
 * Returns { steps: [{at, pct}], errors }. Earned thresholds must rise; mobilization percentages
 * must not fall.
 */
export function parseSteps(text) {
  const steps = [], errors = [];
  const lines = String(text ?? "").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^#/.test(l));
  for (const [i, line] of lines.entries()) {
    const parts = line.split(/\s*(?:,|\t|:|->|=>|=|→)\s*/).filter((p) => p !== "");
    const at = readPct(parts[0]), pct = readPct(parts[1]);
    if (parts.length !== 2 || at == null || pct == null) { errors.push(`Step ${i + 1} ("${line}"): write it as earned %, mobilization %, such as 10, 50.`); continue; }
    steps.push({ at, pct });
  }
  for (let i = 1; i < steps.length; i++) {
    if (steps[i].at <= steps[i - 1].at) errors.push(`Step ${i + 1}: the earned percentage must be higher than the step before.`);
    if (steps[i].pct < steps[i - 1].pct) errors.push(`Step ${i + 1}: the mobilization percentage cannot be lower than the step before.`);
  }
  return { steps, errors };
}

const fmtPct = (r, d = 2) => `${(r * 100).toFixed(d).replace(/\.?0+$/, "")}%`;

/**
 * @param {string} text CSV or tab-separated, one pay application per row, with a header row
 * @param {{contract?: string, mobilization?: string, basis?: "contract"|"less-mob", cap?: string, steps?: string}} s
 */
export function compute(text, s = {}) {
  const out = { rows: [], errors: [], findings: [], totals: null, milestones: [] };
  const contract = parseMoney(s.contract), mob = parseMoney(s.mobilization);
  if (contract == null || contract <= 0) out.errors.push("Enter the original contract sum, including the mobilization line.");
  if (mob == null || mob <= 0) out.errors.push("Enter the mobilization line's scheduled value.");
  else if (contract != null && mob >= contract) out.errors.push("Mobilization must be less than the original contract sum.");
  const cap = readPct(s.cap);
  if (cap === null) out.errors.push("The cap must be a percentage of the original contract from 0 to 100, such as 5, or blank for none.");
  const { steps, errors: stepErrors } = parseSteps(s.steps);
  out.errors.push(...stepErrors);
  if (out.errors.length) return out;

  const basisAmount = s.basis === "contract" ? contract : contract - mob;
  const capAmount = cap === undefined ? null : Math.round(contract * cap);
  const stepAt = (earned) => {
    if (!steps.length) return 1;
    let p = 0;
    for (const st of steps) if (earned + 1e-12 >= st.at) p = st.pct;
    return p;
  };
  // Work to date needed to reach each step, and what that step lets you bill.
  out.milestones = steps.map((st) => {
    const raw = Math.round(mob * st.pct);
    return { at: st.at, pct: st.pct, workNeeded: Math.ceil(basisAmount * st.at), allowed: capAmount == null ? raw : Math.min(raw, capAmount) };
  });

  const grid = parseCsv(text);
  if (grid.length < 2) { out.errors.push("Paste a header row and at least one pay application."); return out; }
  const idx = mapHeaders(grid[0]);
  if (idx.work == null) { out.errors.push("No work to date column. Name a column 'Work to date' (base work completed and stored to date, mobilization left out)."); return out; }

  let prevAllowed = 0, prevWork = null, finalSeen = false;
  for (let r = 1; r < grid.length; r++) {
    const row = grid[r], get = (k) => (idx[k] == null ? "" : String(row[idx[k]] ?? "").trim());
    if (row.every((c) => String(c).trim() === "")) continue;
    const app = get("app") || String(out.rows.length + 1);
    const work = parseMoney(get("work"));
    if (get("work") === "" || work == null || work < 0) { out.errors.push(`Row ${r + 1} (pay app ${app}): work to date is not a dollar figure.`); continue; }
    const billedRaw = get("billed");
    const billed = billedRaw === "" ? null : parseMoney(billedRaw);
    if (billedRaw !== "" && (billed == null || billed < 0)) { out.errors.push(`Row ${r + 1} (pay app ${app}): mobilization billed is not a dollar figure.`); continue; }
    const fin = get("final");
    if (!YES.test(fin) && !NO.test(fin)) { out.errors.push(`Row ${r + 1} (pay app ${app}): final "${fin}" is not yes or no.`); continue; }
    const isFinal = YES.test(fin);
    if (finalSeen) out.findings.push({ severity: "high", title: `Pay app ${app} comes after the one marked final. Only the last pay application is final.` });
    if (isFinal) finalSeen = true;
    if (prevWork != null && work < prevWork) out.findings.push({ severity: "high", title: `Pay app ${app}: work to date (${dollars(work)}) is lower than the pay app before (${dollars(prevWork)}). Work to date is cumulative; check the figure.` });
    if (work > basisAmount) out.findings.push({ severity: "info", title: `Pay app ${app}: work to date (${dollars(work)}) is past the ${dollars(basisAmount)} base. Change orders usually do not count toward the earned percentage; check what your contract counts.` });
    const earned = work / basisAmount;
    const stepPct = stepAt(earned);
    const raw = Math.round(mob * stepPct);
    const allowed = isFinal ? mob : capAmount == null ? raw : Math.min(raw, capAmount);
    const capped = !isFinal && capAmount != null && raw > capAmount;
    out.rows.push({ row: r + 1, app, work, earned, stepPct, allowed, capped, thisPeriod: allowed - prevAllowed, billed, over: billed == null ? null : billed - allowed, isFinal });
    prevAllowed = allowed; prevWork = work;
  }
  if (out.errors.length) return out;
  if (!out.rows.length) { out.errors.push("No pay applications found."); return out; }

  const F = (severity, title) => out.findings.push({ severity, title });
  for (const x of out.rows) {
    if (x.over > 0) F("high", `Pay app ${x.app}: ${dollars(x.billed)} of mobilization billed to date, but ${fmtPct(x.earned)} earned allows ${dollars(x.allowed)}. The ${dollars(x.over)} difference is over-billed; expect the reviewer to cut it, and take it back on the next pay application if they have not.`);
    else if (x.over != null && x.over < 0) F("info", `Pay app ${x.app}: ${dollars(-x.over)} more mobilization could have been billed (${dollars(x.allowed)} allowed, ${dollars(x.billed)} billed). Add it to the next pay application.`);
  }
  const last = out.rows[out.rows.length - 1];
  if (!last.isFinal) {
    const next = out.milestones.find((m) => m.at > last.earned + 1e-12 && m.allowed > last.allowed);
    if (next) F("info", `Next step: ${fmtPct(next.at)} earned, which is ${dollars(next.workNeeded)} of base work to date (${dollars(Math.max(0, next.workNeeded - last.work))} more than pay app ${last.app}), lets you bill ${dollars(next.allowed)} of mobilization in total.`);
    if (last.capped) F("info", `The cap of ${fmtPct(cap)} of the original contract (${dollars(capAmount)}) holds ${dollars(mob - capAmount)} of mobilization until the final pay application. Mark the final pay app in the Final column.`);
  }
  const share = mob / contract;
  if (capAmount != null && mob > capAmount && !out.rows.some((x) => x.capped)) F("info", `Mobilization is ${fmtPct(share)} of the contract, above the ${fmtPct(cap)} cap: ${dollars(mob - capAmount)} of it waits for the final pay application.`);
  out.findings.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "high" ? -1 : 1));
  out.totals = { contract, mob, basisAmount, capAmount, share, allowedToDate: last.allowed, leftOnLine: mob - last.allowed, lastEarned: last.earned, billedToDate: last.billed };
  return out;
}

const cents = (c) => (c / 100).toFixed(2);

/** The mobilization line per pay application in schedule-of-values columns (scheduled value, previous, this period, to date, % complete, balance). */
export function sovCsv(result) {
  const t = result.totals;
  if (!t) return "";
  const head = "Pay app,Description,Scheduled value,From previous application,This period,Completed to date,% complete,Balance to finish";
  const rows = result.rows.map((x) => [x.app, "Mobilization", cents(t.mob), cents(x.allowed - x.thisPeriod), cents(x.thisPeriod), cents(x.allowed), (x.allowed / t.mob * 100).toFixed(2), cents(t.mob - x.allowed)].map(csvCell).join(","));
  return [head, ...rows].join("\n");
}

export function summaryText(result) {
  const t = result.totals;
  if (!t) return "";
  const last = result.rows[result.rows.length - 1];
  const lines = [
    `Mobilization ${dollars(t.mob)} on a ${dollars(t.contract)} contract (${fmtPct(t.share)})${t.capAmount != null ? `; cap before final ${dollars(t.capAmount)}` : ""}`,
    `Earned percentage measured against ${dollars(t.basisAmount)} of base work`,
    `Pay app ${last.app}: ${fmtPct(last.earned)} earned, ${dollars(t.allowedToDate)} of mobilization allowed to date (${dollars(last.thisPeriod)} this period), ${dollars(t.leftOnLine)} left on the line`,
  ];
  if (last.billed != null) lines.push(`Billed to date ${dollars(last.billed)}${last.over > 0 ? `, ${dollars(last.over)} over what the schedule allows` : last.over < 0 ? `, ${dollars(-last.over)} under` : ", matching the schedule"}`);
  for (const m of result.milestones) lines.push(`Step: ${fmtPct(m.at)} earned (${dollars(m.workNeeded)} of base work) allows ${dollars(m.allowed)}`);
  for (const f of result.findings) lines.push(`${f.severity === "high" ? "Check" : "Note"}: ${f.title}`);
  return lines.join("\n");
}

// The worked example on the page. The steps are an example, not any agency's or form's schedule.
export const SAMPLE_SETTINGS = { contract: "480000", mobilization: "24000", basis: "less-mob", cap: "4", steps: "5, 25\n10, 50\n25, 75\n50, 100" };
export function sampleLog() {
  return [
    "Pay app,Work to date,Mobilization billed,Final",
    "1,30000,6000,",
    "2,60000,18000,",
    "3,140000,18000,",
    "4,250000,19200,",
  ].join("\n");
}
