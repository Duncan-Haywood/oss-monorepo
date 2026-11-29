// Procore Pay fee estimator for procore-alternatives.html.
//
// Procore's help centre, read through search results on 2026-11-29 (the session could not load
// procore.com or support.procore.com directly), describes the Procore Pay platform access fee as
// 20 basis points (0.2%) of each invoice's payout amount, collected after the invoice is approved,
// capped at $4,000 per commitment (one subcontract) on a cumulative basis. Whether the
// subcontractor pays it depends on the general contractor: "SC Pays" is the default setting per
// project, and a payor can choose to pay the fee for its specialty contractors. The page links
// each source and says to check the Procore Pay Agreement you are sent.
//
// Model (stated on the page): over a commitment's life its payouts add up to the subcontract value
// plus approved change orders (retainage released at the end is a payout too), so the fee is 0.2%
// of that, never more than $4,000. Per invoice, each payout's fee is rounded to the cent and the
// last one is cut down to what is left under the cap.

export const PROCORE_PAY = { rate: 0.002, capPerCommitment: 4000 };

/** "$1,250,000.50", "1250000", "1.25m", "850k" to a number of dollars. Throws otherwise. */
export function parseMoney(v) {
  const s = String(v ?? "").trim().replace(/^\$/, "").replace(/,/g, "").trim();
  const m = /^(\d+(?:\.\d+)?)\s*([kKmM]?)$/.exec(s);
  if (!m) throw new Error(`"${String(v ?? "").trim()}" is not an amount: write it as 850000, $850,000 or 850k.`);
  const n = Number(m[1]) * (m[2] === "" ? 1 : /k/i.test(m[2]) ? 1e3 : 1e6);
  if (!Number.isFinite(n) || n > 1e10) throw new Error(`"${s}" is too large.`);
  return Math.round(n * 100) / 100;
}

const cents = (x) => Math.round(x * 100) / 100;

/** The fee on one commitment whose payouts add up to `paidOut` dollars. */
export function commitmentFee(paidOut, { rate = PROCORE_PAY.rate, cap = PROCORE_PAY.capPerCommitment } = {}) {
  if (!(paidOut >= 0)) throw new Error("amount must be zero or more");
  return Math.min(cents(paidOut * rate), cap);
}

/** The payout size at which the cap is reached: $2,000,000 at 0.2% and $4,000. */
export function capReachedAt({ rate = PROCORE_PAY.rate, cap = PROCORE_PAY.capPerCommitment } = {}) {
  return cents(cap / rate);
}

/**
 * Fee on each payout of one commitment, in order, with the cumulative cap: each fee is rounded to
 * the cent, and none takes the running total past the cap.
 */
export function feeSchedule(payouts, { rate = PROCORE_PAY.rate, cap = PROCORE_PAY.capPerCommitment } = {}) {
  let total = 0;
  return payouts.map((p) => {
    if (!(p >= 0)) throw new Error("payouts must be zero or more");
    const fee = cents(Math.min(cents(p * rate), cap - total));
    total = cents(total + fee);
    return { payout: p, fee, cumulative: total };
  });
}

/**
 * Commitments from pasted lines "name, subcontract value[, approved change orders[, pay apps]]"
 * (comma or tab; amounts may carry $ but no thousands commas when the line is comma-separated). A first
 * line that does not parse is taken as a header and skipped; any other bad line is reported with
 * its line number and left out.
 */
export function parseCommitments(text) {
  const jobs = [], errors = [];
  const lines = String(text ?? "").split(/\r?\n/);
  const firstLine = lines.findIndex((l) => l.trim());
  lines.forEach((raw, n) => {
    if (!raw.trim()) return;
    const cells = raw.split(raw.includes("\t") ? "\t" : ",").map((c) => c.trim());
    try {
      if (cells.length < 2) throw new Error("needs a name and a subcontract value");
      const [name, v, co = "", apps = ""] = cells;
      const value = parseMoney(v);
      const changeOrders = co === "" ? 0 : parseMoney(co);
      let payApps = null;
      if (apps !== "") {
        if (!/^\d{1,3}$/.test(apps) || Number(apps) < 1) throw new Error("pay apps: a whole number from 1 to 999, or blank");
        payApps = Number(apps);
      }
      jobs.push({ name: name || `Job ${jobs.length + 1}`, value, changeOrders, payApps, line: n + 1 });
    } catch (e) {
      if (jobs.length === 0 && errors.length === 0 && n === firstLine) return; // header
      errors.push(`Line ${n + 1}: ${e.message}`);
    }
  });
  return { jobs, errors };
}

/**
 * Fee per commitment and in total. `gcPays`: the GC has chosen to pay the fee on these projects, so
 * the sub's share is zero (the page still shows what the fee would be).
 */
export function estimate(jobs, { gcPays = false, rate = PROCORE_PAY.rate, cap = PROCORE_PAY.capPerCommitment } = {}) {
  const rows = jobs.map((j) => {
    const paidOut = cents(j.value + j.changeOrders);
    const fee = commitmentFee(paidOut, { rate, cap });
    return {
      name: j.name,
      paidOut,
      fee,
      yours: gcPays ? 0 : fee,
      capped: fee >= cap,
      perPayApp: j.payApps ? cents(fee / j.payApps) : null,
      effectivePct: paidOut > 0 ? Math.round((fee / paidOut) * 100000) / 1000 : 0,
    };
  });
  const totalPaidOut = cents(rows.reduce((s, r) => s + r.paidOut, 0));
  const totalFee = cents(rows.reduce((s, r) => s + r.fee, 0));
  return { rows, totalPaidOut, totalFee, totalYours: gcPays ? 0 : totalFee, cappedJobs: rows.filter((r) => r.capped).length };
}

/** "$1,234.50" */
export function usd(x) {
  const text = `$${Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return x < 0 && /[1-9]/.test(text) ? `-${text}` : text;
}

/** One CSV cell, with spreadsheet formula injection defused (a leading =, +, -, @, tab or CR). */
export function csvCell(c) {
  let s = String(c);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Per-commitment CSV. Job names are the user's own text, so every cell passes csvCell. */
export function toCsv(result) {
  const head = "Commitment,Paid out over the job,Procore Pay fee,Your share,Fee per pay app,Capped";
  const rows = result.rows.map((r) => [r.name, r.paidOut.toFixed(2), r.fee.toFixed(2), r.yours.toFixed(2), r.perPayApp === null ? "" : r.perPayApp.toFixed(2), r.capped ? "yes" : "no"].map(csvCell).join(","));
  return [head, ...rows, ["Total", result.totalPaidOut.toFixed(2), result.totalFee.toFixed(2), result.totalYours.toFixed(2), "", ""].map(csvCell).join(",")].join("\n") + "\n";
}
