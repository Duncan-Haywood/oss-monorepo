// Pay-app volume counter for siteline-alternatives.html.
//
// Siteline publishes no price: its comparison pages say a proposal is "based on monthly pay app
// volume" and billed yearly (siteline.com/compare/procore, read through search results on
// 2026-11-29; the session could not load siteline.com itself). So the useful number to bring to a
// quote, or to any tool priced by jobs rather than seats, is how many pay apps you send a month and
// how many jobs are open at once. This counts both from a list of jobs and their billing months.
//
// Model (stated on the page): a job sends one pay application in each month from its first billing
// month to its last, inclusive. An optional retainage billing, `retainageLag` months after the last
// regular one, adds one more pay app; the job counts as open until that month too. Nothing here is a
// price.

// PayApps' active-job limits per plan, in order. test/siteline.test.mjs binds these to plans.ts.
export const PAYAPPS_JOB_LIMITS = [
  { key: "free", name: "Free", maxActiveJobs: 1 },
  { key: "solo", name: "Solo", maxActiveJobs: 5 },
  { key: "crew", name: "Crew", maxActiveJobs: 20 },
  { key: "company", name: "Company", maxActiveJobs: null },
];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2027-03" (or "2027-3", "3/2027") to a month index (year * 12 + month - 1). Throws otherwise. */
export function parseMonth(v) {
  const s = String(v ?? "").trim();
  const bad = new Error(`"${s}" is not a month: write it as 2027-03 or 3/2027.`);
  let y, m;
  if (/^\d{4}-\d{1,2}$/.test(s)) [y, m] = s.split("-").map((x) => (/^\d+$/.test(x) ? Number(x) : NaN));
  else if (/^\d{1,2}\/\d{4}$/.test(s)) [m, y] = s.split("/").map((x) => (/^\d+$/.test(x) ? Number(x) : NaN));
  else throw bad;
  if (m < 1 || m > 12 || y < 2000 || y > 2100) throw bad;
  return y * 12 + m - 1;
}

/** The retainage field: blank is none (null), else a whole number of months, 1 to 24. */
export function parseLag(v) {
  const s = String(v ?? "").trim();
  if (s === "") return null;
  if (!/^\d{1,2}$/.test(s) || Number(s) < 1 || Number(s) > 24) throw new Error("Retainage months: a whole number from 1 to 24, or blank.");
  return Number(s);
}

/** Month index back to "Mar 2027". */
export function monthLabel(i) {
  return `${MONTHS[i % 12]} ${Math.floor(i / 12)}`;
}

/**
 * Jobs from pasted lines "name, first billing month, last billing month" (comma or tab). A first
 * line that does not parse as a job is taken as a header and skipped; any other bad line is
 * reported with its line number and left out.
 */
export function parseJobs(text) {
  const jobs = [], errors = [];
  const lines = String(text ?? "").split(/\r?\n/);
  lines.forEach((raw, n) => {
    if (!raw.trim()) return;
    const cells = raw.split(raw.includes("\t") ? "\t" : ",").map((c) => c.trim());
    try {
      if (cells.length < 3) throw new Error("needs a name, a first month and a last month");
      const [name, a, b] = cells;
      const first = parseMonth(a), last = parseMonth(b);
      if (last < first) throw new Error("the last month is before the first");
      if (last - first > 120) throw new Error("more than ten years of billing");
      jobs.push({ name: name || `Job ${jobs.length + 1}`, first, last, line: n + 1 });
    } catch (e) {
      if (jobs.length === 0 && errors.length === 0 && n === lines.findIndex((l) => l.trim())) return; // header
      errors.push(`Line ${n + 1}: ${e.message}`);
    }
  });
  return { jobs, errors };
}

/**
 * Pay apps and open jobs per month for `months` months from `start` (a month index).
 * `retainageLag`: months after a job's last regular billing that its retainage is billed (null: none).
 */
export function volume(jobs, { start, months = 12, retainageLag = null } = {}) {
  if (!Number.isInteger(start)) throw new Error("start month needed");
  if (!Number.isInteger(months) || months < 1 || months > 36) throw new Error("months must be 1 to 36");
  if (retainageLag !== null && (!Number.isInteger(retainageLag) || retainageLag < 1 || retainageLag > 24)) {
    throw new Error("retainage months must be a whole number from 1 to 24");
  }
  const rows = [];
  for (let m = start; m < start + months; m++) {
    let payApps = 0, openJobs = 0;
    for (const j of jobs) {
      const end = retainageLag === null ? j.last : j.last + retainageLag;
      if (m >= j.first && m <= j.last) payApps++;
      else if (retainageLag !== null && m === end) payApps++;
      if (m >= j.first && m <= end) openJobs++;
    }
    rows.push({ month: m, label: monthLabel(m), payApps, openJobs });
  }
  const total = rows.reduce((s, r) => s + r.payApps, 0);
  const peak = rows.reduce((a, r) => (r.payApps > a.payApps ? r : a), rows[0]);
  const peakOpen = rows.reduce((a, r) => (r.openJobs > a.openJobs ? r : a), rows[0]);
  return {
    rows,
    total,
    average: Math.round((total / months) * 10) / 10,
    peakPayApps: peak.payApps,
    peakMonth: peak.label,
    peakOpenJobs: peakOpen.openJobs,
    peakOpenMonth: peakOpen.label,
  };
}

/** The smallest PayApps plan whose active-job limit holds `openJobs` at once. */
export function planForOpenJobs(openJobs) {
  return PAYAPPS_JOB_LIMITS.find((p) => p.maxActiveJobs === null || openJobs <= p.maxActiveJobs);
}

/** One CSV cell, with spreadsheet formula injection defused (a leading =, +, -, @, tab or CR). */
export function csvCell(c) {
  let s = String(c);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Month-by-month CSV for a quote request. Job names never reach it; cells pass csvCell anyway. */
export function toCsv(result) {
  return ["Month,Pay apps,Open jobs", ...result.rows.map((r) => [r.label, r.payApps, r.openJobs].map(csvCell).join(","))].join("\n") + "\n";
}
