import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync, mkdtempSync, readdirSync } from "node:fs";
import { registerHooks } from "node:module";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { OUTPUTS, buildJobCost, evaluate, EXAMPLE, FIRST, LAST, TOTAL, MISSING, OVER, COMMITTED } from "./job-cost-template.mjs";

const SOFFICE_PROFILE = `-env:UserInstallation=file://${mkdtempSync(join(tmpdir(), "soffice-profile-"))}`;
const APP_TS = new URL("../payapps/apps/payapps/src/shared/job-cost.ts", import.meta.url);

function unzip(buf) {
  const out = {};
  let p = 0;
  while (buf.readUInt32LE(p) === 0x04034b50) {
    const size = buf.readUInt32LE(p + 18), nlen = buf.readUInt16LE(p + 26), xlen = buf.readUInt16LE(p + 28);
    const name = buf.subarray(p + 30, p + 30 + nlen).toString("utf8");
    out[name] = buf.subarray(p + 30 + nlen + xlen, p + 30 + nlen + xlen + size).toString("utf8");
    p += 30 + nlen + xlen + size;
  }
  return out;
}

const dollars = (s) => (s === "" || s == null ? null : Number(s));
const exampleLines = () => EXAMPLE.lines.map((l) => ({ sv: dollars(l.sv) ?? 0, billed: dollars(l.billed) ?? 0, budget: dollars(l.budget), cost: dollars(l.cost) ?? 0, open: dollars(l.open) ?? 0, ctc: dollars(l.ctc) }));

// Hand-worked on the page (job-cost-report-template.html, "Worked example"), in dollars.
const HAND = {
  lineEac: [4000, 70000, 67000, 56000, 28000, 10500],
  lineVsBudget: [0, 0, 7000, 6000, 0, 1500],
  contract: 318000, billed: 158000, budget: 221000, cost: 112500, open: 53000, eac: 236700,
  remaining: 124200, earned: 151140.68, overUnder: 6859.32, grossToDate: 38640.68, projected: 81300, vsBudget: 14500,
};

test("the committed job cost .xlsx files are exactly what job-cost-template.mjs builds", () => {
  for (const [name, build] of Object.entries(OUTPUTS)) {
    assert.ok(readFileSync(new URL(`./${name}`, import.meta.url)).equals(build()), `${name} is stale: run node job-cost-template.mjs`);
  }
});

test("evaluate gives the page's hand figures for the worked example", () => {
  const cents = (d) => Math.round(d * 100);
  const lines = exampleLines().map((l) => Object.fromEntries(Object.entries(l).map(([k, v]) => [k, v == null ? null : cents(v)])));
  const r = evaluate(lines, { cost: cents(1200), open: 0 });
  assert.deepEqual(r.lines.map((l) => l.eac / 100), HAND.lineEac);
  assert.deepEqual(r.lines.map((l) => l.vsBudget / 100), HAND.lineVsBudget);
  const t = r.totals;
  assert.equal(t.contract / 100, HAND.contract);
  assert.equal(t.cost / 100, HAND.cost);
  assert.equal(t.eac / 100, HAND.eac);
  assert.equal(t.remaining / 100, HAND.remaining);
  assert.equal(t.earned / 100, HAND.earned);
  assert.equal(t.overUnder / 100, HAND.overUnder);
  assert.equal(t.grossToDate / 100, HAND.grossToDate);
  assert.equal(t.projected / 100, HAND.projected);
  assert.equal(t.vsBudget / 100, HAND.vsBudget);
});

// The template's rules are PayApps' rules: random jobs through both must agree.
test("evaluate agrees with PayApps' computeJobCost on 2,000 random jobs", { skip: (!existsSync(APP_TS) || !process.features.typescript) && "PayApps source or Node type stripping not available" }, async () => {
  registerHooks({
    resolve(spec, ctx, next) {
      if (/^\.\.?\//.test(spec) && !/\.[cm]?[jt]s$/.test(spec) && ctx.parentURL?.endsWith(".ts")) {
        try { return next(`${spec}.ts`, ctx); } catch { /* fall through */ }
      }
      return next(spec, ctx);
    },
  });
  const { computeJobCost } = await import(APP_TS.href);
  let seed = 4242;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const AS_OF = "2026-10-31";
  for (let j = 0; j < 2000; j++) {
    const n = 1 + rnd(6);
    const ours = [];
    const appLines = [], entries = [], commitments = [];
    for (let i = 0; i < n; i++) {
      const sv = rnd(5) === 0 ? 0 : rnd(10_000_000);
      const l = {
        sv,
        billed: rnd(sv + 1),
        budget: rnd(4) === 0 ? null : rnd(10_000_000),
        cost: rnd(6) === 0 ? -rnd(50_000) : rnd(12_000_000),
        open: rnd(3) === 0 ? rnd(4_000_000) : 0,
        ctc: rnd(3) === 0 ? rnd(5_000_000) : null,
      };
      ours.push(l);
      const id = `L${i}`;
      appLines.push({ sovLineId: id, itemNumber: String(i + 1), description: "x", scheduledValueCents: l.sv, billedToDateCents: l.billed, budgetCents: l.budget, costToCompleteCents: l.ctc, costToCompleteOn: l.ctc == null ? null : AS_OF });
      if (l.cost !== 0) entries.push({ sovLineId: id, incurredOn: "2026-10-15", amountCents: l.cost, category: "material" });
      // An open commitment with nothing invoiced against it: its open amount is its amount.
      if (l.open > 0) commitments.push({ id: `C${i}`, sovLineId: id, committedOn: "2026-10-01", amountCents: l.open });
    }
    const noLine = { cost: rnd(3) === 0 ? rnd(300_000) - 50_000 : 0, open: rnd(4) === 0 ? rnd(200_000) : 0 };
    if (noLine.cost !== 0) entries.push({ sovLineId: null, incurredOn: "2026-10-20", amountCents: noLine.cost, category: "other" });
    if (noLine.open > 0) commitments.push({ id: "CX", sovLineId: null, committedOn: "2026-10-01", amountCents: noLine.open });
    const app = computeJobCost({ lines: appLines, entries, commitments, asOf: AS_OF });
    const r = evaluate(ours, noLine);
    const ctx = JSON.stringify({ ours, noLine });
    r.lines.forEach((l, i) => {
      assert.equal(l.eac, app.lines[i].estimateAtCompletionCents, `eac line ${i} ${ctx}`);
      assert.equal(l.vsBudget, app.lines[i].estimateVsBudgetCents, `vs budget line ${i} ${ctx}`);
      assert.equal(l.overBudget, app.lines[i].overBudget, `over budget line ${i} ${ctx}`);
    });
    const t = app.totals;
    assert.equal(r.totals.contract, t.contractCents, ctx);
    assert.equal(r.totals.billed, t.billedToDateCents, ctx);
    assert.equal(r.totals.cost, t.costToDateCents, ctx);
    assert.equal(r.totals.eac, t.estimateAtCompletionCents, ctx);
    assert.equal(r.totals.remaining, t.costToCompleteCents, ctx);
    assert.equal(r.totals.earned, t.earnedRevenueCents, ctx);
    assert.equal(r.totals.overUnder, t.overUnderBilledCents, ctx);
    assert.equal(r.totals.grossToDate, t.grossProfitToDateCents, ctx);
    assert.equal(r.totals.projected, t.projectedGrossProfitCents, ctx);
    assert.equal(r.totals.vsBudget, t.estimateVsBudgetCents, ctx);
  }
});

test("one sheet, frozen headers, valid styles, no macros or external links", () => {
  const files = unzip(buildJobCost({}));
  assert.deepEqual(Object.keys(files).sort(), ["[Content_Types].xml", "_rels/.rels", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/workbook.xml", "xl/worksheets/sheet1.xml"]);
  assert.match(files["xl/workbook.xml"], /<sheet name="Job cost report"/);
  assert.match(files["xl/workbook.xml"], /fullCalcOnLoad="1"/);
  const sh = files["xl/worksheets/sheet1.xml"].replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  assert.match(sh, /state="frozen"/);
  assert.match(sh, new RegExp(`<c r="F${TOTAL}"[^>]*><f>SUM\\(F${FIRST}:F${LAST + 1}\\)</f>`));
  for (const [name, body] of Object.entries(files)) {
    assert.doesNotMatch(body, /vbaProject|externalLink|<hyperlink|oleObject|WEBSERVICE|connections/i, name);
  }
});

function soffice() {
  try { execFileSync("soffice", ["--version"], { stdio: "ignore", timeout: 60000 }); return true; } catch { return false; }
}
function recalc(buf) {
  const dir = mkdtempSync(join(tmpdir(), "jobcost-"));
  writeFileSync(join(dir, "in.xlsx"), buf);
  execFileSync("soffice", [SOFFICE_PROFILE, "--headless", "--convert-to", "csv:Text - txt - csv (StarCalc):44,34,UTF8,1,,0,false,true,false,false,false,-1", "--outdir", dir, join(dir, "in.xlsx")], { stdio: "ignore", timeout: 120000 });
  return readFileSync(join(dir, readdirSync(dir).find((f) => f.endsWith(".csv"))), "utf8");
}
// Every regex metacharacter, backslash included, so a flag text is matched literally.
const esc = (s) => s.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
const value = (csv, label) => {
  const line = csv.split(/\r?\n/).find((l) => l.startsWith(label + ",") || l.startsWith(`"${label}",`));
  assert.ok(line, `no row ${label}\n${csv}`);
  return line;
};

test("recalculated, the example matches the page's worked example", { skip: !soffice() && "soffice not installed" }, () => {
  const csv = recalc(buildJobCost(EXAMPLE));
  assert.match(value(csv, "1"), /,4000,3800,,,4000,200,0,200,95%,100%,$/);
  assert.match(value(csv, "2"), /,70000,52000,9000,,70000,18000,0,18000,74\.\d+%,75%,$/);
  assert.match(value(csv, "3"), /,60000,33000,,34000,67000,34000,7000,27000,55%,50%,Your cost to complete puts this line over budget\.$/);
  assert.match(value(csv, "4"), new RegExp(`,50000,12000,44000,,56000,44000,6000,38000,24%,25%,${esc(COMMITTED)}$`));
  assert.match(value(csv, "5"), /,40000,,28000,,,,28000,28000,0,28000,0%,0%,$/);
  assert.match(value(csv, "CO-1"), new RegExp(`,9000,10500,,,10500,0,1500,-1500,116\\.\\d+%,100%,${esc(OVER)}$`));
  assert.match(value(csv, "Totals"), /^Totals,,318000,158000,221000,112500,53000,,236700,124200,14500,109700,50\.\d+%,49\.\d+%,3 line\(s\) to check$/);
  assert.match(value(csv, "Percent complete (cost to date / estimate at completion)"), /,47\.5\d*%/);
  assert.match(value(csv, "Earned revenue (contract x percent complete)"), /,151140\.68,/);
  assert.match(value(csv, "Over (+) or under (-) billed"), /,6859\.32,/);
  assert.match(value(csv, "Gross profit to date (earned - cost to date)"), /,38640\.68,/);
  assert.match(value(csv, "Projected gross profit (contract - estimate at completion)"), /,81300,/);
  assert.match(value(csv, "Projected margin, %"), /,25\.5\d*%/);
});

test("recalculated, a missing budget holds the totals and the blank template shows nothing", { skip: !soffice() && "soffice not installed" }, () => {
  const blank = recalc(buildJobCost({}));
  assert.match(value(blank, "Totals"), /^Totals,,0,0,0,0,0,,0,0,0,0,,,$/);
  assert.match(value(blank, "Earned revenue (contract x percent complete)"), /^"?Earned revenue \(contract x percent complete\)"?,,/);
  const csv = recalc(buildJobCost({ lines: [{ item: "1", description: "No budget yet", sv: "50000", billed: "10000", budget: "", cost: "8000", open: "", ctc: "" }, { item: "2", description: "Budgeted", sv: "20000", billed: "", budget: "15000", cost: "", open: "", ctc: "" }] }));
  assert.match(value(csv, "1"), new RegExp(`,8000,,,,,,,,20%,${esc(MISSING)}$`));
  assert.match(value(csv, "Totals"), /^Totals,,70000,10000,15000,8000,0,,,,,15000,/);
  assert.match(value(csv, "Earned revenue (contract x percent complete)"), /^"?Earned revenue \(contract x percent complete\)"?,,/);
});

test("node job-cost-template.mjs --check passes on the committed files", () => {
  execFileSync(process.execPath, [new URL("./job-cost-template.mjs", import.meta.url).pathname, "--check"], { stdio: "pipe" });
});
