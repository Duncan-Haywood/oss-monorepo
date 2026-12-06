// Pins every figure roofsnap-alternative.html quotes to roofsnap-alternative-bench.mjs: RoofSnap's
// listed prices (dated, with their source), the year-of-reports table, and the roof calculator's
// material list for the roofing estimate guide's worked roof (roof.mjs via
// roof-estimate-guide-bench.mjs), so a change to roof.mjs that moves a count fails here too.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SOURCE, READ_ON, SUBSCRIPTION, reportRows, yearRows, yearPayGo, subscriptionYear, materialList, materialRows } from "./roofsnap-alternative-bench.mjs";

const html = readFileSync(new URL("./roofsnap-alternative.html", import.meta.url), "utf8");
const page = (/** @type {string} */ f) => readFileSync(new URL(`./${f}`, import.meta.url), "utf8");

test("a year of reports is roofs x 12 x the listed price", () => {
  assert.equal(yearPayGo(2, 13), 312);
  assert.equal(yearPayGo(20, 35), 8400);
  assert.equal(subscriptionYear(), 1260);
});

test("the page's tables are the bench's rows", () => {
  for (const row of [...reportRows(), ...yearRows(), ...materialRows()]) assert.ok(html.includes(row), row);
});

test("the worked roof is the guide's roof, and its figures are on the page", () => {
  const m = materialList();
  assert.equal(m.squares, 14.09);
  assert.deepEqual(m.edges, { eaveFeet: 144, hipAndRidgeFeet: 102, hipFeet: 90 });
  for (const t of ["28 x 40 ft house, hip roof at 6:12, 12 in overhang, 14.09 squares", "144 ft of eave", "102 ft of hip and ridge"]) assert.ok(html.includes(t), t);
  assert.ok(page("how-to-estimate-a-roofing-job.html").includes("14.09"));
});

test("RoofSnap's prices link their source, are dated, and match the page's prose", () => {
  assert.ok(html.includes(`<a href="${SOURCE}" rel="noopener">`));
  assert.ok(html.includes(`read on ${READ_ON}`));
  assert.ok(html.includes(`from $${SUBSCRIPTION.monthly} a month per user`));
  const annual = SUBSCRIPTION.annual.map((a) => a.perMonth);
  assert.ok(html.includes(`from $${Math.min(...annual)} to $${Math.max(...annual)} a month per user`));
  assert.ok(html.includes("$1,260 a year"));
});

test("figures quoted from other pages are still on those pages", () => {
  assert.ok(html.includes("1 or 2 rolls short on all 32 roofs") && page("construction-waste-factors.html").includes("1 or 2 rolls short on all 32 roofs"));
  assert.ok(html.includes("12 of 16 hips") && page("how-much-drip-edge-starter-and-ridge-cap.html").includes("12 of 16 hips"));
  assert.ok(html.includes("12.0 to 21.4%") && page("how-many-bundles-of-shingles.html").includes("12.0 to 21.4%"));
  assert.ok(html.includes("11.1%") && page("roof-pitch-multiplier.html").includes("11.1%"));
});

test("FAQ matches its JSON-LD; the page says where RoofSnap wins and that the paid edition is not on sale", () => {
  const faq = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1])).find((b) => b["@type"] === "FAQPage");
  assert.ok(faq && faq.mainEntity.length >= 4);
  for (const q of faq.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(`<p>${q.acceptedAnswer.text}</p>`), q.name);
  }
  assert.match(html, /When RoofSnap is the better pick/);
  assert.match(html, /not on sale yet/);
  assert.match(html, /No warranty/);
  assert.match(html, /not affiliated with RoofSnap/i);
  assert.match(page("sitemap.xml"), /<loc>\.\/roofsnap-alternative\.html<\/loc>/);
  assert.match(page("llms.txt"), /roofsnap-alternative\.html/);
});
