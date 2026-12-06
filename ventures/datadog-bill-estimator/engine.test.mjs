import test from "node:test";
import assert from "node:assert/strict";
import { parseUsageCsv, estimateBill, rankLevers, summarize, normalizeUsage, CSV_TEMPLATE, DEFAULT_PRICES, DEFAULT_ALLOWANCES } from "./engine.mjs";

const item = (est, key) => est.items.find((i) => i.key === key);

test("parseUsageCsv reads header, comments, = and ignores unknown products", () => {
  const { usage, errors, unknown } = parseUsageCsv("product,usage\n# note\ninfra_pro_hosts,50\nLogs Ingested GB = 1_000\nmystery,3\nbilling,Monthly\n");
  assert.deepEqual(errors, []);
  assert.equal(usage.infra_pro_hosts, 50);
  assert.equal(usage.logs_ingested_gb, 1000);
  assert.equal(usage.billing, "monthly");
  assert.deepEqual(unknown, ["mystery"]);
});

test("parseUsageCsv reports bad values", () => {
  const { errors } = parseUsageCsv("containers,abc\nlogs_retention_days,10\nbilling,weekly\njunk");
  assert.equal(errors.length, 4);
});

test("template parses back to defaults", () => {
  const { usage, errors } = parseUsageCsv(CSV_TEMPLATE);
  assert.deepEqual(errors, []);
  assert.deepEqual(normalizeUsage(usage), normalizeUsage({}));
});

test("estimateBill: hosts, allowances and log arithmetic", () => {
  const est = estimateBill({ infra_pro_hosts: 10, containers: 150, custom_metrics: 2000, logs_ingested_gb: 100, logs_indexed_million: 10, logs_retention_days: 15 });
  assert.equal(item(est, "infra_pro").monthly, 150); // 10 x $15
  assert.equal(item(est, "containers").monthly, 100); // (150-50) x $1: Pro includes 5 containers per host
  assert.equal(item(est, "custom_metrics").monthly, 50); // (2000-1000) x $0.05
  assert.equal(item(est, "log_ingest").monthly, 10);
  assert.equal(item(est, "log_index").monthly, 17);
  assert.equal(est.total, 327);
  assert.equal(est.annual, 3924);
});

test("monthly billing costs more than annual on hosts", () => {
  const a = estimateBill({ infra_pro_hosts: 10 }).total;
  const m = estimateBill({ infra_pro_hosts: 10, billing: "monthly" }).total;
  assert.equal(a, 150);
  assert.equal(m, 180);
});

test("rankLevers sorts by saving and computes each against the baseline", () => {
  const usage = { infra_pro_hosts: 50, containers: 900, custom_metrics: 12000, logs_ingested_gb: 2000, logs_indexed_million: 800, apm_hosts: 20 };
  const levers = rankLevers(usage);
  assert.equal(levers[0].id, "log-flex-archive");
  assert.equal(levers[0].saving, 560); // 400M x ($1.70 - $0.30)
  assert.equal(levers.find((l) => l.id === "log-exclusion").saving, 408); // 240M x 1.70
  assert.equal(levers.find((l) => l.id === "log-retention").saving, 344); // 800 x (1.70-1.27)
  for (let i = 1; i < levers.length; i += 1) assert.ok(levers[i - 1].saving >= levers[i].saving);
});

test("annual-commitment lever only for monthly billing; assumptions override", () => {
  assert.ok(!rankLevers({ infra_pro_hosts: 10 }).some((l) => l.id === "annual-commitment"));
  const l = rankLevers({ infra_pro_hosts: 10, billing: "monthly" }).find((x) => x.id === "annual-commitment");
  assert.equal(l.saving, 30);
  const r = rankLevers({ infra_pro_hosts: 100 }, undefined, { rightsizePct: 50 }).find((x) => x.id === "rightsize-hosts");
  assert.equal(r.saving, 750);
});

test("no levers for empty usage; summarize gates on budget", () => {
  assert.deepEqual(rankLevers({}), []);
  const est = estimateBill({ infra_pro_hosts: 10 });
  assert.equal(summarize(est, [], {}).status, "ok");
  assert.equal(summarize(est, [], { budget: 100 }).overBudget, true);
  assert.equal(summarize(est, [], { budget: 150 }).overBudget, false);
  assert.equal(summarize(estimateBill({}), []).status, "none");
});

// Constants pinned to datadoghq.com/pricing/list and the container billing doc,
// checked 2026-12-05 (quality audit 2026-12-05-datadog-bill-estimator.json).
test("list prices and allowances match the published list", () => {
  const P = DEFAULT_PRICES;
  assert.deepEqual([P.infraProHost.annual, P.infraProHost.monthly], [15, 18]);
  assert.deepEqual([P.infraEnterpriseHost.annual, P.infraEnterpriseHost.monthly], [23, 27]);
  assert.deepEqual([P.apmHost.annual, P.apmHost.monthly], [31, 36]);
  assert.deepEqual([P.container.annual, P.container.monthly], [1, 1]);
  assert.deepEqual([P.syntheticsApiPer10k.annual, P.syntheticsApiPer10k.monthly], [5, 6]);
  assert.deepEqual([P.syntheticsBrowserPer1k.annual, P.syntheticsBrowserPer1k.monthly], [12, 15]);
  assert.deepEqual(P.logIndexPerMillion.byRetention, { 3: 1.06, 7: 1.27, 15: 1.7, 30: 2.5 });
  assert.deepEqual(P.logIndexPerMillion.byRetentionMonthly, { 3: 1.27, 7: 1.52, 15: 2.04, 30: 3 });
  assert.deepEqual(DEFAULT_ALLOWANCES, { containersPerProHost: 5, containersPerEnterpriseHost: 10, customMetricsPerProHost: 100, customMetricsPerEnterpriseHost: 200 });
});

test("worked example from the page, recomputed by hand at list prices", () => {
  const usage = { infra_pro_hosts: 50, containers: 900, custom_metrics: 12000, logs_ingested_gb: 2000, logs_indexed_million: 800, logs_retention_days: 15, apm_hosts: 20, synthetics_api_runs: 200000, synthetics_browser_runs: 20000 };
  // monthly: 900 + 650 + 350 + 200 + 800x2.04 + 720 + 120 + 300
  assert.equal(estimateBill({ ...usage, billing: "monthly" }).total, 4872);
  // annual: 750 + 650 + 350 + 200 + 800x1.70 + 620 + 100 + 240
  assert.equal(estimateBill({ ...usage, billing: "annual" }).total, 4270);
  assert.equal(rankLevers({ ...usage, billing: "monthly" }).find((l) => l.id === "annual-commitment").saving, 602);
});

test("Enterprise hosts include 10 containers and 200 custom metrics each", () => {
  const est = estimateBill({ infra_enterprise_hosts: 10, containers: 150, custom_metrics: 2500 });
  assert.equal(item(est, "containers").billable, 50);
  assert.equal(item(est, "custom_metrics").billable, 500);
  const mixed = estimateBill({ infra_pro_hosts: 4, infra_enterprise_hosts: 2, containers: 41 });
  assert.equal(item(mixed, "containers").billable, 1); // 4x5 + 2x10 = 40 free
});

test("engine coerces numeric strings and floors negatives at zero", () => {
  const est = estimateBill({ infra_pro_hosts: "10", containers: -100, logs_ingested_gb: "abc" });
  assert.equal(item(est, "infra_pro").monthly, 150);
  assert.equal(item(est, "containers").note, "50 included with 10 host(s)");
  assert.ok(est.items.every((i) => i.monthly >= 0));
});
