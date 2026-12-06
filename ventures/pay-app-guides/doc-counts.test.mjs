// Quality audit 2026-12-01 (portfolio/quality/audits/2026-12-01-pay-app-guides.json): VENTURE.yaml
// said retainage caps for 16 states while the table had 31, and the README said 37 state
// bond-claim pages while there were 38 plus DC. These tie the counts to the files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const here = (f) => new URL(`./${f}`, import.meta.url);
const read = (f) => readFileSync(here(f), "utf8");

test("VENTURE.yaml's retainage state count matches the retainage table", () => {
  const rows = (read("retainage-explained.html").match(/<tr/g) || []).length - 1; // minus the header row
  const said = Number(read("VENTURE.yaml").match(/retainage caps for (\d+) states/)[1]);
  assert.equal(said, rows);
});

test("README's state bond-claim page count matches the files", () => {
  const files = readdirSync(here("")).filter((f) => f.endsWith("-payment-bond-claims.html"));
  const states = files.filter((f) => !/^(district-of-columbia|miller-act|state)-/.test(f)).length;
  const said = Number(read("README.md").match(/`<state>-payment-bond-claims\.html` \((\d+) states/)[1]);
  assert.equal(said, states);
  assert.ok(files.includes("district-of-columbia-payment-bond-claims.html"));
});

// 2026-12-06 run records: the bond-page count also lives in llms.txt by hand (two runs found
// it stale only when another test tripped). Kentucky's page is a lien on public funds, so it
// counts as a state there but not in the README's `<state>-payment-bond-claims.html` tally.
test("llms.txt states the bond-claim page count and links every page", () => {
  const files = readdirSync(here("")).filter(
    (f) => f.endsWith("-payment-bond-claims.html") && !/^(miller-act|state)-/.test(f),
  );
  files.push("kentucky-public-job-lien-on-funds.html");
  const llms = read("llms.txt");
  const said = Number(llms.match(/one page per state \((\d+) states and the District of Columbia/)[1]);
  assert.equal(said, files.length - 1); // minus DC
  const missing = files.filter((f) => !llms.includes(`/pay-app-guides/${f})`));
  assert.deepEqual(missing, [], "bond pages with no link in llms.txt");
});
